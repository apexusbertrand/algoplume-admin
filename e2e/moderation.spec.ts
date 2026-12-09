import { expect, test, type Page } from '@playwright/test';
import { CODE_VALIDE, installerFauxSupabase, SIGNALEMENT_ID } from './faux-supabase';

async function seConnecter(page: Page, motDePasse = 'bon-mot-de-passe') {
  await page.goto('/');
  await page.getByLabel('Email').fill('admin@exemple.test');
  await page.getByLabel('Mot de passe').fill(motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

test('premier accès : enrôlement du second facteur puis traitement d’un signalement', async ({ page }) => {
  const journal = await installerFauxSupabase(page, { admin: true, apiExigeAal2: true, facteurs: [] });
  await seConnecter(page);

  await expect(page.getByRole('heading', { name: 'Double authentification' })).toBeVisible();
  await expect(page.getByAltText('Code QR à scanner avec Microsoft Authenticator')).toBeVisible();
  await expect(page.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
  expect(journal.enrolements).toBe(1);

  await page.getByLabel('Code à 6 chiffres').fill('000000');
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByRole('alert')).toContainText('Code incorrect');

  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();

  await expect(page.getByRole('heading', { name: 'Signalements' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'U-7F3A9C21' })).toBeVisible();
  await page.getByRole('link', { name: 'Le cachet effacé' }).click();

  await expect(page).toHaveURL(new RegExp(`/signalements/${SIGNALEMENT_ID}$`));
  await expect(page.getByRole('heading', { name: 'Le cachet effacé' })).toBeVisible();
  // Le détail saisi par le lecteur s'affiche en texte brut, jamais interprété.
  await expect(page.getByText('Scène <b>violente</b>.')).toBeVisible();
  const genre = page.getByRole('row', { name: /Genre/ }).filter({ hasText: 'Polar' });
  await expect(genre).toContainText('Tiré au hasard');
  await expect(page.getByRole('row', { name: /Énigme/ })).toContainText('Choisi par le lecteur');
  await expect(page.locator('.texte-nouvelle em')).toHaveText('trop tard');
  await expect(page.getByText('Rythme : à améliorer')).toBeVisible();

  await page.getByLabel(/Note interne/).fill('Violence gratuite.');
  await page.getByRole('button', { name: 'Valider le signalement' }).click();
  await expect(page.getByText('12 minutes rendues au lecteur et nouvelle retirée de ses téléphones. Confirmer ?')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByRole('status')).toContainText('Signalement validé. 12 minutes rendues au lecteur');

  const decision = journal.appelsApi.find((a) => a.chemin.endsWith('/uphold'));
  expect(decision?.corps).toBe(JSON.stringify({ note: 'Violence gratuite.' }));
  // Chaque appel porte la clé publique et un jeton ; après le second facteur, un jeton aal2.
  for (const appel of journal.appelsApi) {
    expect(appel.apikey).toBe('sb_publishable_e2e');
    expect(appel.jeton).toMatch(/^Bearer /);
  }

  await page.getByRole('link', { name: '← Retour à la file' }).click();
  await expect(page.getByText('Aucun signalement en attente.')).toBeVisible();
});

test('un compte qui n’est pas administrateur n’est jamais invité au second facteur', async ({ page }) => {
  const journal = await installerFauxSupabase(page, { admin: false, apiExigeAal2: true, facteurs: [] });
  await seConnecter(page);
  await expect(page.getByRole('heading', { name: 'Accès réservé' })).toBeVisible();
  expect(journal.enrolements).toBe(0);
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
});

test('facteur déjà enrôlé : seul le code est demandé, même si l’API ne contrôle pas encore aal2', async ({ page }) => {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: false,
    facteurs: [{ id: 'facteur-existant', status: 'verified' }],
  });
  await seConnecter(page);
  await expect(page.getByText('Saisissez le code à 6 chiffres affiché par Microsoft Authenticator')).toBeVisible();
  await expect(page.getByAltText('Code QR à scanner avec Microsoft Authenticator')).toHaveCount(0);
  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByRole('heading', { name: 'Signalements' })).toBeVisible();
  expect(journal.enrolements).toBe(0);
});

test('un enrôlement abandonné est effacé avant d’en commencer un nouveau', async ({ page }) => {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: true,
    facteurs: [{ id: 'facteur-abandonne', status: 'unverified' }],
  });
  await seConnecter(page);
  await expect(page.getByAltText('Code QR à scanner avec Microsoft Authenticator')).toBeVisible();
  expect(journal.suppressionsFacteur).toEqual(['facteur-abandonne']);
  expect(journal.enrolements).toBe(1);
});

test('mauvais mot de passe', async ({ page }) => {
  await installerFauxSupabase(page, { admin: true, apiExigeAal2: true, facteurs: [] });
  await seConnecter(page, 'mauvais');
  await expect(page.getByRole('alert')).toHaveText('Email ou mot de passe incorrect.');
});

test('le site refuse de s’ouvrir dans un cadre', async ({ page }) => {
  await installerFauxSupabase(page, { admin: true, apiExigeAal2: true, facteurs: [] });
  await page.goto('/');
  await page.setContent(`<iframe src="${new URL('/', page.url()).toString()}" width="600" height="300"></iframe>`);
  const cadre = page.frameLocator('iframe');
  await expect(cadre.getByText('Ce site ne s’ouvre pas dans un cadre.')).toBeVisible();
  await expect(cadre.getByRole('button', { name: 'Se connecter' })).toHaveCount(0);
});

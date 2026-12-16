import { expect, test, type Page } from '@playwright/test';
import { CODE_VALIDE, installerFauxSupabase, type Journal } from './faux-supabase';

async function seConnecter(page: Page, adresse: string, email: string) {
  await page.goto(adresse);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

const appelleLecteurs = (journal: Journal) => journal.appelsApi.some((a) => a.chemin.startsWith('/admin/lecteurs'));

test('lecteurs : chiffres clés, nouvelles par jour sur 90 jours, fidélité par semaine', async ({ page }) => {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: true,
    facteurs: [{ id: 'facteur-existant', status: 'verified' }],
  });
  await seConnecter(page, '/', 'admin@exemple.test');
  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();

  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Lecteurs' }).click();
  await expect(page).toHaveURL(/\/lecteurs$/);
  await expect(page.getByRole('heading', { name: 'Lecteurs', level: 1 })).toBeVisible();

  // Un seul appel, sans paramètre.
  await expect
    .poll(() => journal.appelsApi.filter((a) => a.chemin.startsWith('/admin/lecteurs')).map((a) => a.chemin))
    .toEqual(['/admin/lecteurs']);

  const cles = page.getByRole('region', { name: 'Chiffres clés' });
  await expect(cles.locator('.tuile', { hasText: /^Inscrits/ })).toContainText('412');
  await expect(cles.locator('.tuile', { hasText: /^Inscrits/ })).toContainText('+96 sur 30 jours, +35,2 % vs les 30 jours d’avant');
  await expect(cles.locator('.tuile', { hasText: /^Actifs sur 30 jours/ })).toContainText('203');
  await expect(cles.locator('.tuile', { hasText: /^Actifs sur 30 jours/ })).toContainText('+26,9 %');
  await expect(cles.locator('.tuile', { hasText: /^Abonnés/ })).toContainText('31');
  await expect(cles.locator('.tuile', { hasText: /^Abonnés/ })).toContainText('dont 9 en essai');
  await expect(cles.locator('.tuile', { hasText: /^Nouvelles/ })).toContainText('2 840');

  // Courbe des nouvelles par jour : 90 jours dans la vue en tableau.
  const parJour = page.getByRole('region', { name: 'Nouvelles par jour' });
  await expect(parJour.getByText('Nouvelles livrées par jour')).toBeVisible();
  await parJour.getByText('Voir le tableau').first().click();
  await expect(parJour.locator('details[open] tbody tr')).toHaveCount(90);

  const engagement = page.getByRole('region', { name: 'Engagement' });
  await expect(engagement.locator('.tuile', { hasText: /^Activation en 7 jours/ })).toContainText('71,4 %');
  await expect(engagement.locator('.tuile', { hasText: /^Nouvelles par actif/ })).toContainText('6');
  await expect(engagement.getByText('11 et plus')).toBeVisible();
  await expect(engagement.getByText('algoplume_mensuel')).toBeVisible();

  // Cohortes : douze semaines, la semaine en cours sans valeur, une semaine de 6 inscrits grisée.
  const fidelite = page.getByRole('region', { name: 'Fidélité par semaine d’inscription' });
  await expect(fidelite.locator('tbody tr')).toHaveCount(12);
  await expect(fidelite.locator('tbody tr').first().locator('td.case-vide')).toHaveCount(8);
  await expect(fidelite.locator('td.case-peu-fiable').first()).toBeVisible();

  // Rien sur un lecteur en particulier.
  await expect(page.locator('main')).not.toContainText('@');
});

test('lecteurs : rien n’est demandé à l’API sans le second facteur', async ({ page }) => {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: true,
    facteurs: [{ id: 'facteur-existant', status: 'verified' }],
  });
  await seConnecter(page, '/lecteurs', 'admin@exemple.test');
  await expect(page.getByText('Saisissez le code à 6 chiffres affiché par Microsoft Authenticator')).toBeVisible();
  expect(appelleLecteurs(journal)).toBe(false);

  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByRole('heading', { name: 'Lecteurs', level: 1 })).toBeVisible();
  await expect.poll(() => appelleLecteurs(journal)).toBe(true);
});

test('lecteurs : un compte qui n’est pas administrateur ne voit rien', async ({ page }) => {
  const journal = await installerFauxSupabase(page, { admin: false, apiExigeAal2: true, facteurs: [] });
  await seConnecter(page, '/lecteurs', 'lecteur@exemple.test');
  await expect(page.getByRole('heading', { name: 'Accès réservé' })).toBeVisible();
  expect(appelleLecteurs(journal)).toBe(false);
  await expect(page.getByRole('link', { name: 'Lecteurs' })).toHaveCount(0);
});

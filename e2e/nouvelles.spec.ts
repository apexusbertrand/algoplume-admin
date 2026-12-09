import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { CODE_VALIDE, idGeneration, idNouvelle, installerFauxSupabase, NOMBRE_NOUVELLES, TITRE_PIEGE, type Journal } from './faux-supabase';

/** Connexion et second facteur (déjà enrôlé), en partant de l'adresse donnée. */
async function entrer(page: Page, adresse = '/'): Promise<Journal> {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: true,
    facteurs: [{ id: 'facteur-existant', status: 'verified' }],
  });
  await page.goto(adresse);
  await page.getByLabel('Email').fill('admin@exemple.test');
  await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();
  return journal;
}

/** Dernier appel GET /admin/shorts (liste), paramètres compris. */
function derniereListe(journal: Journal): URLSearchParams {
  const appel = journal.appelsApi.filter((a) => a.chemin.startsWith('/admin/shorts?')).at(-1);
  return new URLSearchParams(appel?.chemin.split('?')[1] ?? '');
}

test('liste des nouvelles : titres en texte brut, tri, pages et filtres portés par l’adresse', async ({ page }) => {
  const journal = await entrer(page);
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Nouvelles' }).click();

  await expect(page.getByRole('heading', { name: 'Nouvelles', level: 1 })).toBeVisible();
  await expect(page.getByRole('table')).toContainText(`${NOMBRE_NOUVELLES} nouvelles`);
  expect(derniereListe(journal).toString()).toBe('limit=50&offset=0');

  // Un titre qui ressemble à du HTML reste du texte.
  await expect(page.getByRole('link', { name: TITRE_PIEGE })).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  await expect(page.getByRole('row', { name: /La lettre effacée/ })).toContainText('Supprimée par le lecteur');

  // Chaque ligne porte ses paramètres de génération ; ceux tirés au hasard sont marqués.
  const gardien = page.getByRole('row', { name: /Le gardien des brumes/ });
  await expect(gardien.locator('.parametres-ligne li')).toHaveCount(14);
  await expect(gardien.locator('.parametres-ligne')).toContainText('Énigme : Forte');
  await expect(gardien.locator('.parametres-ligne li', { hasText: 'Ton' })).toContainText('(au hasard)');
  await expect(gardien.locator('.parametres-ligne li', { hasText: 'Rythme' })).not.toContainText('(au hasard)');
  await expect(gardien.getByRole('cell').nth(2)).toContainText('(au hasard)');
  await expect(page.getByRole('row', { name: /Nouvelle numéro 5\b/ })).toContainText('Compte effacé');

  // Tri par titre, puis sens inverse.
  await page.getByRole('button', { name: 'Titre' }).click();
  await expect(page).toHaveURL(/\/nouvelles\?tri=titre&sens=asc$/);
  await expect(page.getByRole('columnheader', { name: 'Titre' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.locator('tbody tr').first()).toContainText(TITRE_PIEGE);
  await page.getByRole('button', { name: 'Titre' }).click();
  await expect(page).toHaveURL(/tri=titre&sens=desc$/);
  await expect(page.getByRole('columnheader', { name: 'Titre' })).toHaveAttribute('aria-sort', 'descending');

  // Pages de 50.
  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(page).toHaveURL(/tri=titre&sens=desc&page=2$/);
  await expect(page.getByText('Page 2 sur 3')).toBeVisible();
  await expect.poll(() => derniereListe(journal).get('offset')).toBe('50');

  // Filtres : rien ne part avant « Appliquer », puis tout passe dans l'adresse et dans l'appel.
  await page.getByText('Filtres', { exact: true }).click();
  await page.getByRole('group', { name: 'Genre', exact: true }).getByLabel('Polar').check();
  await page.getByLabel('Énigme, de').selectOption({ label: 'Moyenne' });
  await page.getByRole('combobox', { name: 'Genre', exact: true }).selectOption({ label: 'Tiré au hasard' });
  await page.getByRole('group', { name: 'Lecture', exact: true }).getByLabel('Abandonnée', { exact: true }).check();
  await page.getByLabel('A donné son accord pour la bibliothèque').selectOption({ label: 'Non' });
  await page.getByLabel('Identifiant (U-XXXXXXXX)').fill('u-7f3a9c21');
  await expect(page).toHaveURL(/page=2$/);
  await page.getByRole('button', { name: 'Appliquer les filtres' }).click();

  await expect(page).toHaveURL(
    /\/nouvelles\?genre=polar&enigme=2-4&hasard=genre&lecture=abandonnee&bibliotheque=non&utilisateur=U-7F3A9C21&tri=titre&sens=desc$/,
  );
  await expect(page.getByText('Filtres (6 actifs)')).toBeVisible();
  await expect
    .poll(() => Object.fromEntries(derniereListe(journal)))
    .toEqual({
      genre: 'polar',
      enigme: '2-4',
      hasard: 'genre',
      lecture: 'abandonnee',
      bibliotheque: 'non',
      utilisateur: 'U-7F3A9C21',
      tri: 'titre',
      sens: 'desc',
      limit: '50',
      offset: '0',
    });

  // L'adresse se partage : rechargée, elle redonne la même liste et les mêmes filtres.
  await page.reload();
  await expect(page.getByLabel('Énigme, de')).toHaveValue('2');
  await expect(page.getByRole('group', { name: 'Genre', exact: true }).getByLabel('Polar')).toBeChecked();

  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect(page).toHaveURL(/\/nouvelles\?tri=titre&sens=desc$/);
});

test('recherche plein texte : extrait surligné, tri par pertinence', async ({ page }) => {
  const journal = await entrer(page, '/nouvelles');
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByLabel('Rechercher dans les titres et les textes').fill('phare');
  await page.getByRole('button', { name: 'Rechercher' }).click();

  await expect(page).toHaveURL(/\/nouvelles\?q=phare$/);
  await expect(page.getByRole('table')).toContainText('triées par pertinence');
  await expect.poll(() => derniereListe(journal).get('q')).toBe('phare');
  const ligne = page.getByRole('row', { name: /Le gardien des brumes/ });
  await expect(ligne.locator('mark')).toHaveText('phare');
});

test('fiche : paramètres choisis et tirés, nouvelles voisines, proches et PDF', async ({ page }) => {
  await entrer(page, '/nouvelles');
  await page.getByRole('link', { name: 'Le gardien des brumes' }).click();

  await expect(page).toHaveURL(new RegExp(`/nouvelles/${idNouvelle(0)}$`));
  await expect(page.getByRole('heading', { name: 'Le gardien des brumes', level: 1 })).toBeVisible();
  const choisis = page.locator('.colonne-parametres').filter({ hasText: 'Choisis par le lecteur' });
  const tires = page.locator('.colonne-parametres').filter({ hasText: 'Tirés au hasard' });
  await expect(choisis).toContainText('Durée');
  await expect(choisis).toContainText('Énigme');
  await expect(tires).toContainText('Genre');
  await expect(tires).toContainText('Suspense');
  await expect(tires).not.toContainText('Énigme');
  // Thème libre : la demande du lecteur, en texte, puis ce que le cadrage en a gardé.
  await expect(choisis).toContainText('Thème libre');
  await expect(choisis).toContainText('Un phare <b>hanté</b> et une bouteille de rhum');
  const cadrage = page.locator('.cadrage-theme');
  await expect(cadrage).toContainText('Un phare hanté');
  await expect(cadrage).toContainText('Alcool');
  await expect(cadrage).toContainText('On a gardé le phare hanté, sans l’alcool.');
  await expect(page.getByRole('cell', { name: 'Cadrage du thème' })).toBeVisible();
  await expect(page.getByText('0,0771 $')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Scène 1' })).toBeVisible();
  // Le commentaire du lecteur reste du texte.
  await expect(page.getByText('Très <i>beau</i>.')).toBeVisible();
  await expect(page.getByText('Les <b>dialogues</b>')).toBeVisible();
  await expect(page.getByText('Non notée')).toBeVisible();
  await expect(page.getByRole('link', { name: 'U-7F3A9C21' })).toHaveAttribute('href', '/nouvelles?utilisateur=U-7F3A9C21');
  await expect(page.locator('.liste-proches li')).toHaveCount(2);
  await expect(page.locator('.texte-nouvelle em')).toHaveText('l’aube');

  // Première de la liste : pas de précédente, une suivante.
  await expect(page.getByRole('link', { name: '← Précédente' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Suivante →' }).click();
  await expect(page).toHaveURL(new RegExp(`/nouvelles/${idNouvelle(1)}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITRE_PIEGE);
  await page.getByRole('link', { name: 'Suivante →' }).click();
  await expect(page.getByText(/Supprimée par le lecteur le/)).toBeVisible();
  await page.getByRole('link', { name: '← Précédente' }).click();
  await page.getByRole('link', { name: '← Précédente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Le gardien des brumes');

  const [telechargement] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Télécharger en PDF' }).click(),
  ]);
  expect(telechargement.suggestedFilename()).toBe('algoplume_2026-12-04_le-gardien-des-brumes_33333333.pdf');
  const octets = await readFile(await telechargement.path());
  expect(octets.subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('link', { name: '← Retour à la liste' }).click();
  await expect(page).toHaveURL(/\/nouvelles$/);
});

test('la recherche ouvre une fiche par son identifiant ou filtre par lecteur', async ({ page }) => {
  await entrer(page, '/nouvelles');
  await expect(page.getByRole('table')).toBeVisible();
  const recherche = page.getByLabel('Rechercher dans les titres et les textes');
  await recherche.fill(idNouvelle(2).toUpperCase());
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(new RegExp(`/nouvelles/${idNouvelle(2)}$`));
  await expect(page.getByRole('heading', { name: 'La lettre effacée', level: 1 })).toBeVisible();

  // L'identifiant d'une génération ouvre la fiche de sa nouvelle, à l'adresse de la nouvelle.
  await page.getByRole('link', { name: '← Retour à la liste' }).click();
  await page.getByLabel('Rechercher dans les titres et les textes').fill(idGeneration(0));
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(new RegExp(`/nouvelles/${idNouvelle(0)}$`));
  await expect(page.getByRole('heading', { name: 'Le gardien des brumes', level: 1 })).toBeVisible();

  await page.getByRole('link', { name: '← Retour à la liste' }).click();
  await page.getByLabel('Rechercher dans les titres et les textes').fill('U-7F3A9C21');
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await expect(page).toHaveURL(/\/nouvelles\?utilisateur=U-7F3A9C21$/);
  await expect(page.getByRole('table')).toContainText('40 nouvelles');
});

test('lecture à quatre états : commencée, jamais ouverte, et l’ancien lien « autre »', async ({ page }) => {
  const journal = await entrer(page, '/nouvelles?lecture=autre');
  // « autre » (avant le 8 décembre 2026) se lit comme commencée ou jamais ouverte.
  await expect.poll(() => derniereListe(journal).get('lecture')).toBe('commencee,jamais');
  const lecture = page.getByRole('group', { name: 'Lecture', exact: true });
  await expect(lecture.getByLabel('Commencée', { exact: true })).toBeChecked();
  await expect(lecture.getByLabel('Jamais ouverte', { exact: true })).toBeChecked();
  await expect(lecture.getByLabel('Lue en entier', { exact: true })).not.toBeChecked();
  const tableau = page.getByRole('table');
  await expect(tableau.getByRole('cell', { name: 'Commencée', exact: true }).first()).toBeVisible();
  await expect(tableau.getByRole('cell', { name: 'Lue en entier', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'La lettre effacée' }).click();
  await expect(page.getByText('Commencée le')).toBeVisible();
});

test('sans le second facteur, aucune nouvelle n’est demandée à l’API', async ({ page }) => {
  const journal = await installerFauxSupabase(page, {
    admin: true,
    apiExigeAal2: true,
    facteurs: [{ id: 'facteur-existant', status: 'verified' }],
  });
  await page.goto(`/nouvelles/${idNouvelle(0)}`);
  await page.getByLabel('Email').fill('admin@exemple.test');
  await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByText('Saisissez le code à 6 chiffres affiché par Microsoft Authenticator')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Le gardien des brumes' })).toHaveCount(0);
  expect(journal.appelsApi.some((a) => a.chemin.startsWith('/admin/shorts'))).toBe(false);

  // Une fois le code validé, la fiche demandée s'ouvre.
  await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByRole('heading', { name: 'Le gardien des brumes', level: 1 })).toBeVisible();
});

test('une nouvelle inconnue affiche un message, pas une page vide', async ({ page }) => {
  await entrer(page, `/nouvelles/${idNouvelle(9999)}`);
  await expect(page.getByRole('alert')).toHaveText('Cette nouvelle n’existe pas.');
});

test('un compte qui n’est pas administrateur ne voit pas les nouvelles', async ({ page }) => {
  const journal = await installerFauxSupabase(page, { admin: false, apiExigeAal2: true, facteurs: [] });
  await page.goto('/nouvelles');
  await page.getByLabel('Email').fill('admin@exemple.test');
  await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { name: 'Accès réservé' })).toBeVisible();
  expect(journal.appelsApi.some((a) => a.chemin.startsWith('/admin/shorts'))).toBe(false);
});

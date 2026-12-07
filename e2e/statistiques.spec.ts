import { expect, test, type Page } from '@playwright/test';
import { CODE_VALIDE, installerFauxSupabase, type Journal } from './faux-supabase';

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

/** Paramètres du dernier appel à `prefixe` (`/admin/stats?`, `/admin/stats/croise?`…). */
function dernierAppel(journal: Journal, prefixe: string): URLSearchParams | null {
  const appel = journal.appelsApi.filter((a) => a.chemin === prefixe.replace(/\?$/, '') || a.chemin.startsWith(prefixe)).at(-1);
  return appel ? new URLSearchParams(appel.chemin.split('?')[1] ?? '') : null;
}

function jourParis(decalage = 0): string {
  const d = new Date(
    `${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())}T00:00:00Z`,
  );
  d.setUTCDate(d.getUTCDate() + decalage);
  return d.toISOString().slice(0, 10);
}

test('tableau de bord : chiffres clés, courbes, filtres de la liste et tableau croisé', async ({ page }) => {
  const journal = await entrer(page);
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Statistiques' }).click();
  await expect(page.getByRole('heading', { name: 'Statistiques', level: 1 })).toBeVisible();

  // Sans filtre : les 30 derniers jours, sans tri ni pagination.
  const cles = page.getByRole('region', { name: 'Chiffres clés' });
  await expect(cles.getByText('Nouvelles générées')).toBeVisible();
  await expect(cles).toContainText('412');
  await expect(cles).toContainText('69,1 %');
  await expect(cles).toContainText('21,40 $');
  await expect(cles).toContainText('+8,4 %');
  expect(dernierAppel(journal, '/admin/stats?')?.toString()).toBe('');
  await expect(page.getByRole('button', { name: '30 jours' })).toHaveAttribute('aria-pressed', 'true');

  // Courbe : infobulle au clavier, tableau des valeurs.
  const courbe = page.getByRole('img', { name: /^Nouvelles générées, du/ });
  await courbe.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.infobulle-courbe')).toContainText('10');
  const figure = page.getByRole('figure').filter({ has: courbe });
  await figure.getByText('Voir le tableau').click();
  await expect(figure.getByRole('row')).toHaveCount(32);

  // Paramètres : libellés de l'app ; une valeur absente des critères n'est pas affichée.
  const parametres = page.getByRole('region', { name: 'Paramètres des nouvelles' });
  await expect(parametres.getByText('Très forte')).toBeVisible();
  await expect(parametres.getByText('Sombre')).toBeVisible();

  // Carte note genre × durée : valeurs écrites, case peu fiable signalée.
  const carte = page.getByRole('region', { name: 'Note moyenne par genre et durée' });
  await expect(carte.getByRole('row', { name: /Polar/ })).toContainText('3,00');
  await expect(carte.getByRole('row', { name: /Romance/ })).toContainText('peu fiable');
  const notes = journal.appelsApi.find((a) => a.chemin.startsWith('/admin/stats/croise?') && a.chemin.includes('indicateur=note_moyenne'));
  expect(new URLSearchParams(notes?.chemin.split('?')[1]).get('colonnes')).toBe('duree');

  // Raccourci de période : appliqué tout de suite, porté par l'adresse.
  await page.getByRole('button', { name: '7 jours' }).click();
  await expect(page).toHaveURL(new RegExp(`du=${jourParis(-6)}`));
  await expect.poll(() => dernierAppel(journal, '/admin/stats?')?.get('du')).toBe(jourParis(-6));

  // Les filtres de la liste s'appliquent aux statistiques. La période est un filtre actif : le panneau est ouvert.
  await page.getByRole('group', { name: 'Genre', exact: true }).getByLabel('Polar').check();
  await page.getByRole('button', { name: 'Appliquer les filtres' }).click();
  await expect(cles).toContainText('37');
  const appel = dernierAppel(journal, '/admin/stats?');
  expect(appel?.get('genre')).toBe('polar');
  for (const cle of ['tri', 'sens', 'limit', 'offset', 'page']) expect(appel?.has(cle)).toBe(false);
  await expect(page.getByRole('link', { name: 'Voir ces nouvelles dans la liste' })).toHaveAttribute('href', /genre=polar/);

  // Tableau croisé : barres sans colonnes, carte avec ; le choix reste dans l'adresse.
  const croise = page.getByRole('region', { name: 'Tableau croisé' });
  await expect(croise.getByRole('figure')).toContainText('Taux de lecture complète par genre');
  await croise.getByLabel('Indicateur').selectOption('note_moyenne');
  await croise.getByLabel('En colonnes').selectOption('origine.genre');
  await expect(page).toHaveURL(/indicateur=note_moyenne/);
  await expect(page).toHaveURL(/colonnes=origine.genre/);
  await expect(croise.getByRole('columnheader', { name: 'Au hasard' })).toBeVisible();
  const croiseAppel = dernierAppel(journal, '/admin/stats/croise?');
  expect(croiseAppel?.get('indicateur')).toBe('note_moyenne');
  expect(croiseAppel?.get('lignes')).toBe('genre');
  expect(croiseAppel?.get('colonnes')).toBe('origine.genre');
  expect(croiseAppel?.get('genre')).toBe('polar');

  // Recharger la page garde filtres et choix.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Tableau croisé' }).getByLabel('En colonnes')).toHaveValue('origine.genre');
});

test('qualité : test A/B et indicateurs par axe, cellules peu fiables grisées', async ({ page }) => {
  const journal = await entrer(page, '/qualite');
  await expect(page.getByRole('heading', { name: 'Qualité', level: 1 })).toBeVisible();

  const ab = page.getByRole('region', { name: 'Test A/B' });
  await expect(ab.getByRole('columnheader', { name: 'Challenger (version 2)' })).toBeVisible();
  await expect(ab).toContainText('20,0 % des commandes');
  await expect(ab).toContainText('Attendre');
  await expect(ab).toContainText('+4,2 %');

  const appel = dernierAppel(journal, '/admin/qualite?');
  expect(appel?.get('axe')).toBe('version');
  expect(appel?.get('depuis')).toBe(jourParis(-29));
  expect(appel?.get('jusqu')).toBe(jourParis());

  await page.getByRole('button', { name: 'Genre', exact: true }).click();
  await expect(page).toHaveURL(/axe=genre/);
  const ligne = page.getByRole('row', { name: /Romance/ });
  await expect(ligne).toContainText('peu fiable');
  await expect(ligne).toHaveClass(/ligne-peu-fiable/);
  expect(dernierAppel(journal, '/admin/qualite?')?.get('axe')).toBe('genre');

  await page.getByRole('button', { name: 'Version et genre' }).click();
  await expect(
    page
      .getByRole('figure')
      .filter({ hasText: 'Score moyen par version et genre' })
      .getByRole('row', { name: /Version 2/ }),
  ).toContainText('peu fiable');
});

test('coûts : en dollars, comptes par identifiant seulement, lien vers leurs nouvelles', async ({ page }) => {
  const journal = await entrer(page, '/couts');
  await expect(page.getByRole('heading', { name: 'Coûts', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Chiffres clés' })).toContainText('Total');
  await expect(page.getByText(/Seuils d’alerte : 5,43 \$ par jour/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Alertes envoyées' })).toContainText('Coût du jour d’un compte');

  await page.getByRole('button', { name: '7 jours' }).click();
  await expect.poll(() => dernierAppel(journal, '/admin/stats/couts?')?.get('depuis')).toBe(jourParis(-6));

  const comptes = page.getByRole('region', { name: 'Comptes les plus coûteux' });
  await expect(comptes).toContainText('Compte effacé');
  await expect(comptes).not.toContainText('@');
  await comptes.getByRole('link', { name: 'U-7F3A9C21' }).click();
  await expect(page).toHaveURL(/\/nouvelles\?utilisateur=U-7F3A9C21/);
});

const ROUTES_LOT_C = ['/admin/stats', '/admin/qualite', '/admin/comparaison'];
const appelleLotC = (journal: Journal) => journal.appelsApi.some((a) => ROUTES_LOT_C.some((r) => a.chemin.startsWith(r)));

for (const adresse of ['/statistiques', '/qualite', '/couts']) {
  test(`${adresse} : rien n’est demandé à l’API sans le second facteur`, async ({ page }) => {
    const journal = await installerFauxSupabase(page, {
      admin: true,
      apiExigeAal2: true,
      facteurs: [{ id: 'facteur-existant', status: 'verified' }],
    });
    await page.goto(adresse);
    await page.getByLabel('Email').fill('admin@exemple.test');
    await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByText('Saisissez le code à 6 chiffres affiché par Microsoft Authenticator')).toBeVisible();
    expect(appelleLotC(journal)).toBe(false);

    await page.getByLabel('Code à 6 chiffres').fill(CODE_VALIDE);
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Statistiques|Qualité|Coûts/);
    await expect.poll(() => appelleLotC(journal)).toBe(true);
  });

  test(`${adresse} : un compte qui n’est pas administrateur ne voit rien`, async ({ page }) => {
    const journal = await installerFauxSupabase(page, { admin: false, apiExigeAal2: true, facteurs: [] });
    await page.goto(adresse);
    await page.getByLabel('Email').fill('lecteur@exemple.test');
    await page.getByLabel('Mot de passe').fill('bon-mot-de-passe');
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('heading', { name: 'Accès réservé' })).toBeVisible();
    expect(appelleLotC(journal)).toBe(false);
  });
}

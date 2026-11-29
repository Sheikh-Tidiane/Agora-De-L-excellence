import { randomInt } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { randomClient, signInAsAdmin, testUser } from "./support/parcours";

/**
 * Tournois de l'esprit, aux échecs : le responsable des tournois crée un tournoi d'échecs (forme
 * imposée), apparie à la main (avec une exemption), saisit les résultats 1 / ½ / 0, valide et
 * publie ; le site public montre le classement (points, Buchholz) sous l'onglet « Échecs »,
 * jamais côté Scrabble. Contrôle visuel à 1440 px (administration) et 375 px (site public).
 *
 * Joueurs : Fall bat Ba, Sy exempt ; puis Sy et Fall font nulle, Ba exempt.
 * Points : Fall 1½, Sy 1½, Ba 1. Buchholz : Fall = Ba (1) + Sy (1½) = 2½ ; Sy = Fall (1½) = 1½.
 * Classement : Fall, Sy, Ba.
 */
test.use({ extraHTTPHeaders: randomClient() });

const local = (offsetMinutes: number) =>
  new Date(Date.now() + offsetMinutes * 60_000).toISOString().slice(0, 16);

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

test("échecs : création, exemption, résultats, validation, classement Buchholz public", async ({
  page,
  browser,
  request,
  isMobile,
}) => {
  test.skip(
    isMobile,
    "L’administration d’un tournoi se fait sur ordinateur (fiche publique à 375 px ci-dessous).",
  );
  test.setTimeout(300_000);
  const tag = randomInt(1e9);
  const name = `E2E-Echecs ${tag}`;
  const [fall, ba, sy] = [`E2E Fall ${tag}`, `E2E Ba ${tag}`, `E2E Sy ${tag}`];
  const staff = `echecs-${tag}@e2e.agora.test`;
  const admin = await browser.newPage({
    extraHTTPHeaders: randomClient(),
    viewport: { width: 1440, height: 900 },
  });
  admin.on("dialog", (dialog) => void dialog.accept());
  try {
    await signInAsAdmin(admin, request, staff, "scrabble");

    // Création : le choix « Échecs » impose la formule.
    await admin.goto("/admin/scrabble");
    await expect(
      admin.getByRole("heading", { level: 1, name: "Tournois de l’esprit" }),
    ).toBeVisible();
    await admin.getByRole("link", { name: "Nouveau tournoi" }).click();
    await admin.getByLabel("Nom du tournoi").fill(name);
    await admin.getByLabel("Début").fill(local(-60));
    await admin.getByRole("radio", { name: "Échecs" }).check({ force: true });
    await expect(admin.getByText(/Échecs : tournoi individuel, parties à deux/)).toBeVisible();
    await expect(admin.getByLabel("Mode de jeu")).toHaveCount(0);
    await admin.getByRole("button", { name: "Créer le tournoi" }).click();
    await expect(admin).toHaveURL(/\/admin\/scrabble\/[a-z0-9]+$/);
    await expect(admin.getByText(/^Échecs ·/)).toBeVisible();

    // Trois joueurs extérieurs.
    await admin.getByRole("button", { name: "Inscrire un joueur" }).click();
    await admin.getByRole("radio", { name: "Participant extérieur" }).click();
    const roster = admin.getByRole("region", { name: /^Joueurs/ });
    for (const player of [fall, ba, sy]) {
      await admin.getByRole("textbox", { name: "Nom", exact: true }).fill(player);
      await admin.getByRole("button", { name: "Inscrire", exact: true }).click();
      await expect(roster.getByText(player, { exact: true })).toBeVisible();
    }
    await admin.getByRole("button", { name: "Lancer le tournoi" }).click();
    await expect(admin.getByText("En cours", { exact: true }).first()).toBeVisible();

    const pair = async (white: string, black: string | null) => {
      await admin
        .getByRole("combobox", { name: "Blancs", exact: true })
        .last()
        .selectOption({ label: white });
      await admin
        .getByRole("combobox", { name: "Noirs", exact: true })
        .last()
        .selectOption({ label: black ?? "Exempt (sans adversaire, 1 point)" });
      await admin.getByRole("button", { name: "Apparier" }).last().click();
      await expect(admin.getByText(black ? "Partie ajoutée." : "Exemption ajoutée.")).toBeVisible();
    };
    const enter = async (round: number, result: string) => {
      await admin
        .getByRole("link", { name: "Résultats", exact: true })
        .nth(round - 1)
        .click();
      await expect(admin.getByRole("heading", { level: 1, name: `Manche ${round}` })).toBeVisible();
      // Next garde la page précédente, masquée : on ne regarde que ce qui est visible.
      await expect(admin.getByText(/exempt : 1 point/).filter({ visible: true })).toBeVisible();
      await admin.getByRole("radio", { name: result }).click();
      await expect(admin.getByRole("radio", { name: result })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      if (round === 1) {
        await noHorizontalScroll(admin);
        await admin.screenshot({
          path: "docs/captures/tournois/1440-saisie-echecs.png",
          fullPage: true,
        });
      }
      await admin.getByRole("link", { name: "Retour au tournoi" }).click();
    };

    // Manche 1 : Fall (Blancs) bat Ba ; Sy exempt.
    await admin.getByRole("button", { name: "Nouvelle manche" }).click();
    await expect(admin.getByText("Manche 1", { exact: true })).toBeVisible();
    await pair(fall, ba);
    await pair(sy, null);
    await enter(1, "Victoire des Blancs");

    // Manche 2 : Sy (Blancs) et Fall font nulle ; Ba exempt.
    await admin.getByRole("button", { name: "Nouvelle manche" }).click();
    await expect(admin.getByText("Manche 2", { exact: true })).toBeVisible();
    await pair(sy, fall);
    await pair(ba, null);
    await enter(2, "Partie nulle");

    // Classement provisoire : Buchholz départage Fall et Sy.
    const provisional = admin.getByRole("table", { name: "Joueurs" });
    await expect(provisional.getByRole("columnheader", { name: "Buchholz" })).toBeVisible();
    await expect(provisional.getByRole("row").nth(1)).toContainText(fall);
    await expect(provisional.getByRole("row").nth(1)).toContainText("1½");
    await expect(provisional.getByRole("row").nth(1)).toContainText("2½");
    await expect(provisional.getByRole("row").nth(2)).toContainText(sy);
    await expect(provisional.getByRole("row").nth(3)).toContainText(ba);
    await admin.screenshot({
      path: "docs/captures/tournois/1440-feuille-echecs.png",
      fullPage: true,
    });

    await admin.getByRole("button", { name: "Marquer comme terminé" }).click();
    await admin.getByRole("button", { name: "Valider les résultats" }).click();
    await expect(admin.getByText("Résultats validés.")).toBeVisible();
    await admin.getByRole("button", { name: "Publier les résultats" }).click();
    await expect(admin.getByText(/Résultats publiés/)).toBeVisible();

    // Site public, à 375 px : onglet Échecs, palmarès, fiche avec points et Buchholz.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/tournois?jeu=echecs");
    await expect(page.getByRole("link", { name: "Échecs" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const palmares = page.getByRole("region", { name: "Palmarès échecs" });
    await expect(palmares.getByText(fall)).toBeVisible();
    await noHorizontalScroll(page);
    await palmares.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name: "Classement final" })).toBeVisible();
    const table = page.getByRole("table", { name: "Classement des joueurs" });
    await expect(table.getByRole("columnheader", { name: "Points" })).toBeVisible();
    await expect(table.getByRole("row").nth(1)).toContainText(fall);
    await expect(page.getByText(/Départage : Buchholz/)).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: "docs/captures/tournois/375-fiche-echecs.png", fullPage: true });

    // Côté Scrabble : le tournoi d'échecs n'apparaît pas.
    await page.goto("/tournois?jeu=scrabble");
    await expect(page.getByText(name)).toHaveCount(0);
    // Ancienne adresse : redirigée.
    await page.goto("/scrabble");
    await expect(page).toHaveURL(/\/tournois\?jeu=scrabble$/);
  } finally {
    await admin.close();
    testUser("delete-tournaments", "E2E-Echecs");
    testUser("delete", staff);
  }
});

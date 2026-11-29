import { expect, test, type Page } from "@playwright/test";
import { randomClient, signInAsAdmin, testUser } from "./support/parcours";

/**
 * Programme inter-écoles, à 375 px et 1440 px : la page publique présente la démarche ; un
 * établissement envoie « Mon établissement veut participer » (erreurs explicites, puis succès) ;
 * le club reçoit l'e-mail ; sur ordinateur, un responsable retrouve la demande dans
 * l'administration et la passe en « contactée » puis « partenaire ». L'accueil renvoie vers la page.
 */
test.use({ extraHTTPHeaders: randomClient() });

const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

test("programme inter-écoles : page, demande d’un établissement, suivi dans l’administration", async ({
  page,
  browser,
  request,
  isMobile,
}) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const width = isMobile ? 375 : 1440;
  const school = `E2E-Lycée ${stamp}-${width}`;
  const contactEmail = `ecole-${stamp}-${width}@e2e.agora.test`;
  const adminEmail = `ecoles-admin-${stamp}-${width}@e2e.agora.test`;
  await page.setViewportSize({ width, height: isMobile ? 812 : 900 });
  try {
    // Accueil : le bloc du programme remplace celui du lancement.
    await page.goto("/");
    const block = page.getByRole("region", { name: "L’Agora va à la rencontre des écoles." });
    await expect(block).toBeVisible();
    await block.getByRole("link", { name: "Découvrir le programme" }).click();
    await expect(page).toHaveURL(/\/programme-inter-ecoles$/);

    // La démarche, en quatre temps.
    await expect(
      page.getByRole("heading", { level: 1, name: "L’Agora va à la rencontre des écoles." }),
    ).toBeVisible();
    for (const step of [
      "Des partenariats avec les établissements",
      "Une équipe par établissement",
      "Des activités préparatoires et des phases de sélection",
      "Une grande finale inter-écoles de Génie en herbe",
    ]) {
      await expect(page.getByRole("heading", { level: 3, name: step })).toBeVisible();
    }
    await noHorizontalScroll(page);

    // Formulaire : erreurs explicites, puis envoi.
    await page.getByRole("button", { name: "Envoyer la demande" }).click();
    await expect(page.getByText("Indiquez le nom de l’établissement.")).toBeVisible();
    await expect(page.getByText("Choisissez le type d’établissement.")).toBeVisible();
    await page.getByLabel("Nom de l’établissement").fill(school);
    await page.getByLabel("Type d’établissement").selectOption("LYCEE");
    await page.getByLabel("Ville ou commune").fill("Guédiawaye");
    await page.getByLabel(/Nombre approximatif d’élèves/).fill("40");
    await page.getByLabel("Votre nom").fill("Awa Diop");
    await page.getByLabel("Votre fonction").fill("Professeure de français");
    await page.getByLabel("Téléphone").fill("12");
    await page.getByLabel("Adresse e-mail").fill(contactEmail);
    await page.getByLabel("Message").fill("Notre club de lecture compte une trentaine d’élèves.");
    await page.screenshot({ path: `docs/captures/inter-ecoles/${width}-page.png`, fullPage: true });
    await page.getByRole("button", { name: "Envoyer la demande" }).click();
    await expect(page.getByText(/Indiquez un numéro valide/)).toBeVisible();
    await page.getByLabel("Téléphone").fill("77 123 45 67");
    await page.getByRole("button", { name: "Envoyer la demande" }).click();
    await expect(
      page.getByText(new RegExp(`La demande de ${school} est bien arrivée`)),
    ).toBeVisible();

    // Le club est prévenu par e-mail ; répondre écrit au contact.
    await expect(async () => {
      const found = await request.get(`${mailpit}/api/v1/search`, {
        params: { query: `subject:"${school}"`, limit: "1" },
      });
      const { messages } = (await found.json()) as { messages: { ID: string; Subject: string }[] };
      expect(messages[0]?.Subject).toContain("[Inter-écoles]");
      const message = await request.get(`${mailpit}/api/v1/message/${messages[0]!.ID}`);
      const body = (await message.json()) as { Text: string; ReplyTo: { Address: string }[] };
      expect(body.Text).toContain("Professeure de français");
      expect(body.ReplyTo.map((r) => r.Address)).toContain(contactEmail);
    }).toPass({ timeout: 30_000 });

    if (isMobile) return;
    // Administration : la demande, son suivi.
    const admin = await browser.newPage({
      extraHTTPHeaders: randomClient(),
      viewport: { width: 1440, height: 900 },
    });
    await signInAsAdmin(admin, request, adminEmail);
    await expect(
      admin
        .getByRole("navigation")
        .getByRole("link", { name: /^Établissements/ })
        .first(),
    ).toBeVisible();
    await admin.goto("/admin/etablissements");
    await admin.getByLabel("Rechercher dans : Demandes des établissements").fill(school);
    const row = admin.getByRole("row").filter({ hasText: school });
    await expect(row.getByText("Nouvelle")).toBeVisible();
    await row.getByRole("button", { name: school }).click();
    const panel = admin.getByRole("dialog");
    await expect(panel.getByText("Environ 40")).toBeVisible();
    await expect(panel.getByText("Awa Diop, Professeure de français")).toBeVisible();
    await panel.getByRole("radio", { name: "Contactée" }).click();
    await expect(panel.getByRole("radio", { name: "Contactée" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await panel.getByRole("radio", { name: "Partenaire" }).click();
    await expect(panel.getByRole("radio", { name: "Partenaire" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await admin.screenshot({ path: "docs/captures/inter-ecoles/1440-admin.png" });
    await admin.keyboard.press("Escape");
    await expect(row.getByText("Partenaire")).toBeVisible();
    await admin.close();
  } finally {
    testUser("delete-school-requests", school);
    testUser("delete", adminEmail);
  }
});

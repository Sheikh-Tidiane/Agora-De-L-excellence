import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { randomClient, signInAsAdmin, testUser } from "./support/parcours";

/**
 * Boutons de suppression de l'administration (ordinateur ; panneau du message aussi à 375 px) :
 * message de contact, demande d'adhésion, brouillons d'article, de rencontre et de tournoi,
 * badge décerné à la main, carte de membre révoquée. Chaque suppression demande une confirmation.
 */
test.use({ extraHTTPHeaders: randomClient() });

const tool = (...args: string[]) =>
  execFileSync("pnpm", ["exec", "tsx", "e2e/support/test-user.ts", ...args], {
    encoding: "utf8",
    shell: true,
  })
    .trim()
    .split("\n")
    .pop()!;

/** Accepte la prochaine fenêtre de confirmation et vérifie son texte. */
const confirmNext = (page: Page, text: RegExp) =>
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toMatch(text);
    void dialog.accept();
  });

test("suppressions : message, demande, brouillons, badge, carte", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "L’administration se vérifie sur ordinateur.");
  test.setTimeout(300_000);
  const stamp = Date.now();
  const prefix = `E2E-Suppr-${stamp}`;
  const adminEmail = `suppr-admin-${stamp}@e2e.agora.test`;
  const requestEmail = `suppr-demande-${stamp}@e2e.agora.test`;
  const memberEmail = `suppr-membre-${stamp}@e2e.agora.test`;
  try {
    // --- Message de contact ---
    const subject = `${prefix} message`;
    await page.goto("/contact");
    await page.getByLabel("Votre nom").fill("Awa Essai");
    await page.getByLabel("Adresse e-mail").fill("awa.essai@e2e.agora.test");
    await page.getByLabel("Objet").fill(subject);
    await page.getByLabel("Votre message").fill("Message indésirable à supprimer, pour le test.");
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(page.getByText(/Message envoyé\./)).toBeVisible();

    await signInAsAdmin(page, request, adminEmail);
    await page.goto("/admin/messages");
    await page.getByLabel("Rechercher dans : Messages de contact").fill(subject);
    const message = page.getByRole("row").filter({ hasText: subject });
    await message.getByRole("button", { name: "Awa Essai" }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("button", { name: "Supprimer" })).toBeVisible();
    // Contrôle visuel du panneau à 375 px : le bouton tient sans déborder.
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(panel.getByRole("button", { name: "Supprimer" })).toBeInViewport();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: "docs/captures/suppressions/375-message.png" });
    await page.setViewportSize({ width: 1440, height: 900 });
    confirmNext(page, /Supprimer définitivement le message de Awa Essai/);
    await panel.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Message supprimé.")).toBeVisible();
    await expect(message).toHaveCount(0);

    // --- Demande d'adhésion (indésirable) ---
    testUser("create-request", requestEmail);
    await page.goto("/admin/memberships");
    await page.getByLabel("Rechercher dans : Demandes d’adhésion").fill(requestEmail);
    const pending = page.getByRole("row").filter({ hasText: requestEmail });
    await pending.click();
    confirmNext(page, /Supprimer définitivement la demande de Awa Demande/);
    await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Demande supprimée.")).toBeVisible();
    await expect(pending).toHaveCount(0);

    // --- Brouillon d'article ---
    const articleId = tool("create-draft-article", `${prefix} article`);
    await page.goto(`/admin/articles/${articleId}`);
    confirmNext(page, /Supprimer définitivement l’article/);
    await page.getByRole("button", { name: "Supprimer" }).click();
    await expect(page).toHaveURL(/\/admin\/articles$/);
    await page.getByLabel("Rechercher dans : Articles").fill(prefix);
    await expect(page.getByRole("row").filter({ hasText: prefix })).toHaveCount(0);

    // --- Brouillon de rencontre (créé ici, jamais publié) ---
    await page.goto("/admin/events/new");
    await page.getByLabel("Titre").fill(`${prefix} rencontre`);
    const next = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Début").fill(`${next}T18:00`);
    await page.getByLabel("Présentation").fill("Brouillon créé par erreur.");
    await page.getByRole("button", { name: "Créer le brouillon" }).click();
    await expect(page).toHaveURL(/\/admin\/events\/(?!new$)[a-z0-9]+$/);
    confirmNext(page, /Supprimer définitivement le brouillon/);
    await page.getByRole("button", { name: "Supprimer le brouillon" }).click();
    await expect(page).toHaveURL(/\/admin\/events$/);
    await page.getByLabel("Rechercher dans : Événements").fill(prefix);
    await expect(page.getByRole("row").filter({ hasText: prefix })).toHaveCount(0);

    // --- Brouillon de tournoi ---
    const tournamentId = tool("create-draft-tournament", `${prefix} tournoi`);
    await page.goto(`/admin/scrabble/${tournamentId}`);
    confirmNext(page, /Supprimer définitivement ce brouillon de tournoi/);
    await page.getByRole("button", { name: "Supprimer le brouillon" }).click();
    await expect(page).toHaveURL(/\/admin\/scrabble$/);

    // --- Badge décerné à la main, puis retiré ---
    testUser("create", memberEmail, "Moussa", "member");
    testUser("member-number", memberEmail);
    const memberId = tool("member-id", memberEmail);
    await page.goto(`/admin/points?membre=${memberId}`);
    await page.locator("#badge-motif").fill("Attribué par erreur");
    await page.getByRole("button", { name: "Décerner le badge" }).click();
    await expect(page.getByText("Badge décerné.")).toBeVisible();
    await expect(page.getByText("Badges décernés à la main")).toBeVisible();
    await page.getByRole("button", { name: "Retirer", exact: true }).click();
    await page.getByRole("button", { name: "Retirer le badge" }).click();
    await expect(page.getByText(/Indiquez le motif/)).toBeVisible();
    await page.getByLabel(/Motif du retrait/).fill("Mauvais membre");
    await page.getByRole("button", { name: "Retirer le badge" }).click();
    await expect(page.getByText("Badges décernés à la main")).toHaveCount(0);

    // --- Carte de membre révoquée ---
    await page.goto("/admin/members");
    await page.getByLabel("Rechercher dans : Membres").fill(memberEmail);
    await page.getByRole("row").filter({ hasText: memberEmail }).click();
    await page.getByRole("button", { name: "Révoquer la carte de membre…" }).click();
    await page.getByLabel("Motif").fill("Carte perdue");
    await page.getByRole("button", { name: "Révoquer la carte", exact: true }).click();
    await expect(page.getByText(/Carte révoquée/)).toBeVisible();
  } finally {
    testUser("delete-contact", prefix);
    testUser("delete-content", prefix);
    testUser("delete-tournaments", prefix);
    testUser("delete-events", prefix);
    for (const email of [requestEmail, memberEmail, adminEmail]) testUser("delete", email);
  }
});

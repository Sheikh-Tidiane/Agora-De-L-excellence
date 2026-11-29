-- Tournois de l'esprit (Scrabble et échecs), 2/2.
-- 1. Chaque tournoi porte un jeu ; tous les tournois existants sont du Scrabble (aucune perte).
ALTER TABLE "Tournament" ADD COLUMN "game" "Game" NOT NULL DEFAULT 'SCRABBLE';

-- 2. Records tenus par jeu : les records actuels restent des records Scrabble.
ALTER TABLE "ScrabbleRecord" ADD COLUMN "game" "Game" NOT NULL DEFAULT 'SCRABBLE';

-- 3. Jeu précisé sur la fiche d'une initiation ou d'un tournoi (null : les deux, ou non précisé).
ALTER TABLE "Event" ADD COLUMN "game" "Game";
ALTER TABLE "Event" ADD CONSTRAINT "Event_game_activity" CHECK (
  "game" IS NULL OR "activities" && ARRAY['INITIATION_SCRABBLE', 'TOURNOI_SCRABBLE']::"EventType"[]
);

-- 4. Échecs : résultat sur la partie ; exemption = partie sans joueur B, résultat BYE.
ALTER TABLE "Match" ADD COLUMN "chessResult" "ChessResult";
ALTER TABLE "Match" ALTER COLUMN "participantBId" DROP NOT NULL;
ALTER TABLE "Match" ADD CONSTRAINT "Match_bye_shape" CHECK (
  ("participantBId" IS NULL) = ("chessResult" IS NOT DISTINCT FROM 'BYE')
);
ALTER TABLE "Match" ADD CONSTRAINT "Match_chess_status" CHECK (
  "chessResult" IS NULL OR "status" <> 'SCHEDULED'
);

-- 5. Forme d'un tournoi d'échecs : individuel, partie à deux, classement aux points (et
--    réciproquement, la règle des échecs n'existe que pour les échecs).
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_chess_shape" CHECK (
  ("game" = 'ECHECS') = ("rankingRule" = 'ECHECS_POINTS')
  AND ("game" <> 'ECHECS' OR ("format" = 'INDIVIDUAL' AND "gameMode" = 'CLASSIC'))
);

-- 6. Index par jeu.
DROP INDEX "Tournament_status_startsAt_idx";
CREATE INDEX "Tournament_game_status_startsAt_idx" ON "Tournament"("game", "status", "startsAt");
DROP INDEX "ScrabbleRecord_category_supersededAt_idx";
CREATE INDEX "ScrabbleRecord_game_category_supersededAt_idx" ON "ScrabbleRecord"("game", "category", "supersededAt");

-- 7. Badges : « Maître des lettres » récompense désormais une victoire au Scrabble ; nouveau
--    badge « Maître de l'échiquier » pour une victoire aux échecs (aussi dans le seed).
UPDATE "Badge"
SET "criterion" = 'SCRABBLE_TOURNAMENTS_WON', "description" = 'Victoire dans un tournoi de Scrabble.'
WHERE "code" = 'maitre_des_lettres';
INSERT INTO "Badge" ("id", "code", "name", "description", "criterion", "threshold", "isActive", "updatedAt")
VALUES ('badge_maitre_echiquier', 'maitre_de_l_echiquier', 'Maître de l’échiquier',
        'Victoire dans un tournoi d’échecs.', 'ECHECS_TOURNAMENTS_WON', 1, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

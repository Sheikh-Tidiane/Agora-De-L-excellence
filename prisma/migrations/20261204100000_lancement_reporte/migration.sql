-- Lancement reporté (décision du comité, 29/11/2026) : date et lieu ne sont plus fixés. L'événement
-- de lancement repasse en brouillon (rien n'est supprimé), sa date redevient provisoire et le lieu
-- « à confirmer » : plus rien n'en paraît sur le site public. Sans effet s'il n'existe pas.
UPDATE "Event"
SET "status" = 'DRAFT', "isTentative" = true, "location" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'lancement-de-l-agora';

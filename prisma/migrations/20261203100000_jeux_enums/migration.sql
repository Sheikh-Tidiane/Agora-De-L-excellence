-- Tournois de l'esprit (Scrabble et échecs), 1/2 : types et valeurs d'énumération seulement.
-- PostgreSQL refuse d'utiliser une valeur ajoutée par ADD VALUE dans la même transaction :
-- les colonnes, contraintes et données qui s'en servent sont dans la migration suivante.

CREATE TYPE "Game" AS ENUM ('SCRABBLE', 'ECHECS');

CREATE TYPE "ChessResult" AS ENUM ('A_WIN', 'DRAW', 'B_WIN', 'A_FORFEIT', 'B_FORFEIT', 'DOUBLE_FORFEIT', 'BYE');

ALTER TYPE "RankingRule" ADD VALUE 'ECHECS_POINTS';

ALTER TYPE "BadgeCriterion" ADD VALUE 'SCRABBLE_TOURNAMENTS_WON';
ALTER TYPE "BadgeCriterion" ADD VALUE 'ECHECS_TOURNAMENTS_WON';

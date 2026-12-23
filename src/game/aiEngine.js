import { Chess } from 'chess.js';

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-Square Tables from White's perspective (rank 8 at row 0, rank 1 at row 7)
const PST = {
  p: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 27, 27, 10, 5, 5],
    [0, 0, 0, 24, 24, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  n: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 12, 16, 16, 12, 0, -30],
    [-30, 5, 16, 22, 22, 16, 5, -30],
    [-30, 0, 16, 22, 22, 16, 0, -30],
    [-30, 5, 12, 16, 16, 12, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  b: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 6, 10, 10, 6, 0, -10],
    [-10, 5, 6, 12, 12, 6, 5, -10],
    [-10, 0, 10, 12, 12, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 6, 0, 0, 0, 0, 6, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  r: [
    [0, 0, 0, 2, 2, 0, 0, 0],
    [6, 12, 12, 12, 12, 12, 12, 6],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 4, 8, 8, 4, 0, 0],
  ],
  q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  k: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20],
  ],
  kEnd: [
    [-50, -40, -30, -20, -20, -30, -40, -50],
    [-30, -20, -10, 0, 0, -10, -20, -30],
    [-30, -10, 20, 30, 30, 20, -10, -30],
    [-30, -10, 30, 40, 40, 30, -10, -30],
    [-30, -10, 30, 40, 40, 30, -10, -30],
    [-30, -10, 20, 30, 30, 20, -10, -30],
    [-30, -30, 0, 0, 0, 0, -30, -30],
    [-50, -30, -30, -30, -30, -30, -30, -50],
  ],
};

function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let nonPawnMaterial = 0;

  // Quick count to detect endgame
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell && cell.type !== 'p' && cell.type !== 'k') {
        nonPawnMaterial += PIECE_VALUES[cell.type];
      }
    }
  }
  const isEndgame = nonPawnMaterial < 2600;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) continue;
      const base = PIECE_VALUES[cell.type];
      const table = cell.type === 'k' && isEndgame ? PST.kEnd : PST[cell.type];
      const pstRow = cell.color === 'w' ? r : 7 - r;
      const posBonus = table[pstRow][f];
      if (cell.color === 'w') {
        score += base + posBonus;
      } else {
        score -= base + posBonus;
      }
    }
  }

  return score;
}

function scoreMoveOrder(move) {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion] * 8;
  }
  if (move.san.includes('+')) score += 60;
  if (move.flags.includes('k') || move.flags.includes('q')) score += 45;
  return score;
}

function quiescence(chess, alpha, beta, maximizing, qDepth) {
  const standPat = evaluateBoard(chess);
  if (qDepth <= 0) return standPat;

  let best = standPat;
  if (maximizing) {
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
  } else {
    if (best <= alpha) return best;
    if (best < beta) beta = best;
  }

  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion)
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const move of captures) {
    chess.move(move);
    const val = quiescence(chess, alpha, beta, !maximizing, qDepth - 1);
    chess.undo();

    if (maximizing) {
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    } else {
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
  }

  return best;
}

function minimax(chess, depth, alpha, beta, maximizing, useQuiescence, deadline) {
  if (Date.now() > deadline) {
    return evaluateBoard(chess);
  }
  if (depth === 0 || chess.isGameOver()) {
    if (useQuiescence && !chess.isGameOver()) {
      return quiescence(chess, alpha, beta, maximizing, 2);
    }
    return evaluateBoard(chess);
  }

  const moves = chess.moves({ verbose: true }).sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, false, useQuiescence, deadline);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, true, useQuiescence, deadline);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function computeBestAIMove(fen, difficulty = 'medium') {
  return new Promise((resolve) => {
    setTimeout(() => {
      const chess = new Chess(fen);
      const moves = chess.moves({ verbose: true });
      if (moves.length === 0) {
        resolve(null);
        return;
      }

      const maximizing = chess.turn() === 'w';
      const config = {
        easy: { depth: 1, quiescence: false, noise: 95, timeBudgetMs: 400 },
        medium: { depth: 2, quiescence: true, noise: 18, timeBudgetMs: 900 },
        hard: { depth: 3, quiescence: true, noise: 4, timeBudgetMs: 1800 },
      }[difficulty] || { depth: 2, quiescence: true, noise: 18, timeBudgetMs: 900 };

      const deadline = Date.now() + config.timeBudgetMs;
      const ordered = moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

      let bestMove = ordered[0];
      let bestScore = maximizing ? -Infinity : Infinity;
      let alpha = -Infinity;
      let beta = Infinity;

      for (const move of ordered) {
        chess.move(move);
        const exactScore = minimax(
          chess,
          config.depth - 1,
          alpha,
          beta,
          !maximizing,
          config.quiescence,
          deadline
        );
        chess.undo();

        // Add tiny controlled randomness for variety without corrupting alpha-beta bounds
        const jittered = exactScore + (Math.random() - 0.5) * config.noise;

        if (maximizing) {
          if (jittered > bestScore) {
            bestScore = jittered;
            bestMove = move;
          }
          if (exactScore > alpha) alpha = exactScore;
        } else {
          if (jittered < bestScore) {
            bestScore = jittered;
            bestMove = move;
          }
          if (exactScore < beta) beta = exactScore;
        }
      }

      resolve(bestMove);
    }, 260);
  });
}


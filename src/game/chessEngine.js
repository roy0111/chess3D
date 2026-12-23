import { Chess } from 'chess.js';

export const PIECE_INFO = {
  p: { name: 'Pawn', value: 1, w: '♙', b: '♟' },
  n: { name: 'Knight', value: 3, w: '♘', b: '♞' },
  b: { name: 'Bishop', value: 3, w: '♗', b: '♝' },
  r: { name: 'Rook', value: 5, w: '♖', b: '♜' },
  q: { name: 'Queen', value: 9, w: '♕', b: '♛' },
  k: { name: 'King', value: 0, w: '♔', b: '♚' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function squareToCoords(square) {
  const file = square.charCodeAt(0) - 97; // 0..7 (a..h)
  const rank = parseInt(square[1], 10) - 1; // 0..7 (1..8)
  return { file, rank };
}

export function coordsToSquare(file, rank) {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}`;
}

export class ChessGameEngine {
  constructor() {
    this.chess = new Chess();
    this.crushRecords = [];
    this.moveRecords = [];
    this._nextCrushId = 1;
  }

  reset() {
    this.chess.reset();
    this.crushRecords = [];
    this.moveRecords = [];
    this._nextCrushId = 1;
  }

  fen() {
    return this.chess.fen();
  }

  turn() {
    return this.chess.turn(); // 'w' or 'b'
  }

  board() {
    return this.chess.board();
  }

  getPiece(square) {
    return this.chess.get(square);
  }

  getLegalMoves(square) {
    return this.chess.moves({ square, verbose: true });
  }

  getAllLegalMoves() {
    return this.chess.moves({ verbose: true });
  }

  needsPromotion(from, to) {
    const piece = this.chess.get(from);
    if (!piece || piece.type !== 'p') return false;
    const targetRank = to[1];
    if ((piece.color === 'w' && targetRank === '8') || (piece.color === 'b' && targetRank === '1')) {
      const legal = this.chess.moves({ square: from, verbose: true });
      return legal.some((m) => m.to === to && m.flags.includes('p'));
    }
    return false;
  }

  findKingSquare(color) {
    const b = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = b[r][f];
        if (cell && cell.type === 'k' && cell.color === color) {
          return cell.square;
        }
      }
    }
    return null;
  }

  makeMove(from, to, promotion = 'q') {
    let move;
    try {
      move = this.chess.move({ from, to, promotion });
    } catch {
      return null;
    }
    if (!move) return null;

    const ply = this.moveRecords.length + 1;
    const moveNumber = Math.ceil(ply / 2);
    const inCheck = this.chess.inCheck();
    const isCheckmate = this.chess.isCheckmate();

    let crushRecord = null;
    if (move.captured) {
      const isEnPassant = move.flags.includes('e');
      const isPromo = move.flags.includes('p');
      const capturedSquare = isEnPassant ? `${move.to[0]}${move.from[1]}` : move.to;
      const attackerColor = move.color;
      const victimColor = attackerColor === 'w' ? 'b' : 'w';
      const attackerMeta = PIECE_INFO[move.piece];
      const victimMeta = PIECE_INFO[move.captured];

      let crushType = 'Direct Crush';
      if (isEnPassant) crushType = 'En Passant Crush';
      else if (isPromo) crushType = 'Promotion Crush';

      crushRecord = {
        id: this._nextCrushId++,
        ply,
        moveNumber,
        turnColor: attackerColor,
        attacker: {
          type: move.piece,
          color: attackerColor,
          name: attackerMeta.name,
          symbol: attackerMeta[attackerColor],
        },
        victim: {
          type: move.captured,
          color: victimColor,
          name: victimMeta.name,
          symbol: victimMeta[victimColor],
          value: victimMeta.value,
        },
        from: move.from,
        to: move.to,
        capturedSquare,
        san: move.san,
        crushType,
        isCheck: inCheck,
        isCheckmate,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };
      this.crushRecords.push(crushRecord);
    }

    const record = {
      ply,
      moveNumber,
      move,
      crushRecord,
      inCheck,
      isCheckmate,
    };
    this.moveRecords.push(record);
    return record;
  }

  undo() {
    const undone = this.chess.undo();
    if (!undone) return null;
    const popped = this.moveRecords.pop();
    if (popped && popped.crushRecord) {
      this.crushRecords.pop();
    }
    return popped || { move: undone, crushRecord: null };
  }

  getCrushStats() {
    const whiteCrushes = this.crushRecords.filter((c) => c.turnColor === 'w');
    const blackCrushes = this.crushRecords.filter((c) => c.turnColor === 'b');
    const whiteScore = whiteCrushes.reduce((sum, c) => sum + c.victim.value, 0);
    const blackScore = blackCrushes.reduce((sum, c) => sum + c.victim.value, 0);
    return {
      total: this.crushRecords.length,
      whiteCrushes,
      blackCrushes,
      whiteScore,
      blackScore,
      advantage: whiteScore - blackScore,
    };
  }

  getGameStatus() {
    const turn = this.chess.turn();
    const turnName = turn === 'w' ? 'White' : 'Black';
    if (this.chess.isCheckmate()) {
      const winner = turn === 'w' ? 'Black' : 'White';
      return {
        over: true,
        state: 'checkmate',
        winner: turn === 'w' ? 'b' : 'w',
        title: `Checkmate! ${winner} Wins`,
        subtitle: `${turnName}'s King has been crushed with no escape.`,
      };
    }
    if (this.chess.isStalemate()) {
      return {
        over: true,
        state: 'stalemate',
        winner: null,
        title: 'Draw by Stalemate',
        subtitle: `${turnName} has no legal moves available.`,
      };
    }
    if (this.chess.isThreefoldRepetition()) {
      return {
        over: true,
        state: 'draw',
        winner: null,
        title: 'Draw by Repetition',
        subtitle: 'Position repeated three times.',
      };
    }
    if (this.chess.isInsufficientMaterial()) {
      return {
        over: true,
        state: 'draw',
        winner: null,
        title: 'Draw — Insufficient Material',
        subtitle: 'Neither side can force checkmate.',
      };
    }
    if (this.chess.isDraw()) {
      return {
        over: true,
        state: 'draw',
        winner: null,
        title: 'Draw (50-Move Rule)',
        subtitle: '50 moves without pawn advance or capture.',
      };
    }
    const inCheck = this.chess.inCheck();
    return {
      over: false,
      state: inCheck ? 'check' : 'playing',
      winner: null,
      inCheck,
      kingInCheckSquare: inCheck ? this.findKingSquare(turn) : null,
      title: inCheck ? `${turnName} is in CHECK!` : `${turnName}'s Turn`,
      subtitle: inCheck ? 'Protect the King immediately.' : 'Select a piece to move.',
    };
  }
}


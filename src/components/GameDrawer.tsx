import { Dices, Gamepad2, RotateCcw, X } from 'lucide-react';
import type { GameState, PendingGameInvite, RpsChoice } from '../types';

const RPS_LABELS: Record<RpsChoice, string> = {
  rock: 'حجر',
  paper: 'ورقة',
  scissors: 'مقص',
};

const GAME_TITLES: Record<'xo' | 'rps', string> = {
  xo: 'إكس أو (X/O)',
  rps: 'حجر · ورقة · مقص',
};

interface GameDrawerProps {
  isOpen: boolean;
  gameState: GameState | null;
  pendingInvite: PendingGameInvite | null;
  onCloseDrawer: () => void;
  onInvite: (game: 'xo' | 'rps') => void;
  onAcceptInvite: () => void;
  onDeclineInvite: () => void;
  onCloseGame: () => void;
  onXoMove: (index: number) => void;
  onXoRematch: () => void;
  onRpsPick: (choice: RpsChoice) => void;
  onRpsRematch: () => void;
}

export default function GameDrawer({
  isOpen,
  gameState,
  pendingInvite,
  onCloseDrawer,
  onInvite,
  onAcceptInvite,
  onDeclineInvite,
  onCloseGame,
  onXoMove,
  onXoRematch,
  onRpsPick,
  onRpsRematch,
}: GameDrawerProps) {
  if (!isOpen && !gameState && !pendingInvite) return null;

  return (
    <div className="border-b border-[#dfe6e3] dark:border-[#223238] bg-white dark:bg-[#121c20] shrink-0">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3">
        {!gameState && pendingInvite && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
              <Gamepad2 className="w-4 h-4 shrink-0 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
              <span>
                {pendingInvite.from === 'self'
                  ? `تم إرسال دعوة للعب ${GAME_TITLES[pendingInvite.game]} — بانتظار قبول الطرف الآخر...`
                  : `دعاك الطرف الآخر للعب ${GAME_TITLES[pendingInvite.game]}`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pendingInvite.from === 'stranger' && (
                <button
                  type="button"
                  onClick={onAcceptInvite}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  قبول واللعب
                </button>
              )}
              <button
                type="button"
                onClick={onDeclineInvite}
                className="px-3 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#526562] dark:text-[#a6bbb7] text-xs font-semibold hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] transition-colors whitespace-nowrap cursor-pointer"
              >
                {pendingInvite.from === 'self' ? 'إلغاء الدعوة' : 'رفض'}
              </button>
            </div>
          </div>
        )}

        {gameState?.type === 'xo' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                <span>إكس أو ({gameState.mySymbol})</span>
                <span className="text-[#8aa09c] dark:text-[#556f6c]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs tabular-nums text-[#526562] dark:text-[#a6bbb7]">
                  أنت {gameState.scores.self} — المقابل {gameState.scores.stranger}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseGame}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إغلاق اللعبة</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="grid grid-cols-3 gap-1.5 w-[186px] shrink-0" dir="ltr">
                {gameState.board.map((cell, idx) => {
                  const isWinCell = gameState.winningLine?.includes(idx) ?? false;
                  const canPlay =
                    cell === null && gameState.winner === null && gameState.turn === gameState.mySymbol;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canPlay}
                      onClick={() => onXoMove(idx)}
                      className={`h-14 rounded-xl border text-lg font-bold flex items-center justify-center transition-colors ${
                        isWinCell
                          ? 'bg-[#0d746b] dark:bg-[#14b8a6] border-[#0d746b] dark:border-[#2dd4bf] text-white dark:text-[#071615]'
                          : cell === null
                            ? canPlay
                              ? 'bg-[#f6f8f7] dark:bg-[#0b1214] border-[#dfe6e3] dark:border-[#223238] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] cursor-pointer'
                              : 'bg-[#f6f8f7]/60 dark:bg-[#0b1214]/60 border-[#dfe6e3] dark:border-[#223238] text-[#8aa09c] dark:text-[#556f6c] cursor-default'
                            : 'bg-[#f6f8f7] dark:bg-[#19262b] border-[#cbd6d2] dark:border-[#2e434a] text-[#0f1f1d] dark:text-[#eef4f2]'
                      }`}
                    >
                      {cell ?? ''}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 flex flex-col items-center sm:items-start gap-2.5 text-center sm:text-right">
                {gameState.winner === null ? (
                  <p className="text-xs sm:text-sm font-semibold text-[#526562] dark:text-[#a6bbb7]">
                    {gameState.turn === gameState.mySymbol
                      ? `دورك الآن (${gameState.mySymbol})`
                      : `دور الطرف الآخر (${gameState.turn})...`}
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                      {gameState.winner === 'draw'
                        ? 'تعادل!'
                        : gameState.winner === gameState.mySymbol
                          ? 'مبروك، فزت بهذه الجولة!'
                          : 'فاز الطرف الآخر بهذه الجولة'}
                    </p>
                    <button
                      type="button"
                      onClick={onXoRematch}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>جولة جديدة</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {gameState?.type === 'rps' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#0f1f1d] dark:text-[#eef4f2]">
                <span>حجر · ورقة · مقص (جولة {gameState.round})</span>
                <span className="text-[#8aa09c] dark:text-[#556f6c]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs tabular-nums text-[#526562] dark:text-[#a6bbb7]">
                  أنت {gameState.scores.self} — المقابل {gameState.scores.stranger}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseGame}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إغلاق اللعبة</span>
              </button>
            </div>

            {gameState.winner === null ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {(['rock', 'paper', 'scissors'] as RpsChoice[]).map((choice) => {
                    const picked = gameState.myPick === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={gameState.myPick !== null}
                        onClick={() => onRpsPick(choice)}
                        className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                          picked
                            ? 'bg-[#0d746b] dark:bg-[#14b8a6] border-[#0d746b] dark:border-[#2dd4bf] text-white dark:text-[#071615]'
                            : gameState.myPick === null
                              ? 'bg-[#f6f8f7] dark:bg-[#0b1214] border-[#dfe6e3] dark:border-[#223238] text-[#0f1f1d] dark:text-[#eef4f2] hover:border-[#0d746b] dark:hover:border-[#2dd4bf] cursor-pointer'
                              : 'bg-[#f6f8f7]/60 dark:bg-[#0b1214]/60 border-[#dfe6e3] dark:border-[#223238] text-[#8aa09c] dark:text-[#556f6c] cursor-default'
                        }`}
                      >
                        {RPS_LABELS[choice]}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-medium text-[#526562] dark:text-[#94aba7]">
                  {gameState.myPick
                    ? 'تم تسجيل اختيارك سراً — بانتظار الطرف الآخر...'
                    : gameState.strangerPicked
                      ? 'الطرف الآخر اختار! اختر حركتك الآن'
                      : 'اختر حركتك (تُكشف معاً)'}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-semibold text-[#0f1f1d] dark:text-[#eef4f2]">
                  <span>
                    أنت: <strong>{gameState.myPick ? RPS_LABELS[gameState.myPick] : '—'}</strong>
                  </span>
                  <span className="mx-2 text-[#8aa09c] dark:text-[#556f6c]" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    المقابل:{' '}
                    <strong>{gameState.strangerPick ? RPS_LABELS[gameState.strangerPick] : '—'}</strong>
                  </span>
                  <span className="mx-2 text-[#8aa09c] dark:text-[#556f6c]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold">
                    {gameState.winner === 'draw'
                      ? 'تعادل!'
                      : gameState.winner === 'self'
                        ? 'فزت بالجولة!'
                        : 'فاز الطرف الآخر'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRpsRematch}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>جولة جديدة</span>
                </button>
              </div>
            )}
          </div>
        )}

        {isOpen && !gameState && !pendingInvite && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onInvite('xo')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d746b] hover:bg-[#095c55] dark:bg-[#14b8a6] dark:hover:bg-[#2dd4bf] text-white dark:text-[#071615] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>العب إكس أو (X/O)</span>
              </button>
              <button
                type="button"
                onClick={() => onInvite('rps')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#dfe6e3] dark:border-[#223238] bg-[#f6f8f7] dark:bg-[#0b1214] text-[#0f1f1d] dark:text-[#eef4f2] text-xs font-bold hover:border-[#0d746b] dark:hover:border-[#2dd4bf] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5 text-[#0d746b] dark:text-[#2dd4bf]" aria-hidden="true" />
                <span>حجر · ورقة · مقص</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onCloseDrawer}
              className="text-xs font-medium text-[#526562] dark:text-[#94aba7] hover:text-[#0f1f1d] dark:hover:text-[#eef4f2] whitespace-nowrap cursor-pointer"
            >
              إخفاء
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

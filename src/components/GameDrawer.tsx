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
    <div className="border-b border-[#dde3ee] dark:border-[#1f293d] bg-white dark:bg-[#131926] shrink-0">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3">
        {!gameState && pendingInvite && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#eef2ff]">
              <Gamepad2 className="w-4 h-4 shrink-0 text-[#3b4cca] dark:text-[#818cf8]" aria-hidden="true" />
              <span>
                {pendingInvite.from === 'self'
                  ? `تم إرسال دعوة للعب ${GAME_TITLES[pendingInvite.game]} — بانتظار القبول...`
                  : `دعاك الطرف الآخر للعب ${GAME_TITLES[pendingInvite.game]}`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pendingInvite.from === 'stranger' && (
                <button
                  type="button"
                  onClick={onAcceptInvite}
                  className="px-3.5 py-1.5 rounded-lg bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  قبول واللعب
                </button>
              )}
              <button
                type="button"
                onClick={onDeclineInvite}
                className="px-3 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-[#4b5565] dark:text-[#a8b3cc] text-xs font-semibold hover:text-[#111827] dark:hover:text-[#eef2ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                {pendingInvite.from === 'self' ? 'إلغاء' : 'رفض'}
              </button>
            </div>
          </div>
        )}

        {gameState?.type === 'xo' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                <span>إكس أو ({gameState.mySymbol})</span>
                <span className="text-[#8492a6]" aria-hidden="true">·</span>
                <span className="font-mono text-xs tabular-nums text-[#4b5565] dark:text-[#a8b3cc]">
                  أنت {gameState.scores.self} — المقابل {gameState.scores.stranger}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseGame}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748b] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff] whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إغلاق</span>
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
                          ? 'bg-[#3b4cca] dark:bg-[#6366f1] border-[#3b4cca] dark:border-[#818cf8] text-white dark:text-[#0b0f19]'
                          : cell === null
                            ? canPlay
                              ? 'bg-[#f4f6fa] dark:bg-[#0d111a] border-[#dde3ee] dark:border-[#1f293d] hover:border-[#3b4cca] dark:hover:border-[#818cf8] cursor-pointer'
                              : 'bg-[#f4f6fa]/60 dark:bg-[#0d111a]/60 border-[#dde3ee] dark:border-[#1f293d] text-[#8492a6] cursor-default'
                            : 'bg-[#f4f6fa] dark:bg-[#1a2234] border-[#cbd5e1] dark:border-[#2a3650] text-[#111827] dark:text-[#eef2ff]'
                      }`}
                    >
                      {cell ?? ''}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 flex flex-col items-center sm:items-start gap-2.5 text-center sm:text-right">
                {gameState.winner === null ? (
                  <p className="text-xs sm:text-sm font-semibold text-[#4b5565] dark:text-[#a8b3cc]">
                    {gameState.turn === gameState.mySymbol
                      ? `دورك الآن (${gameState.mySymbol})`
                      : `دور الطرف الآخر (${gameState.turn})...`}
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                      {gameState.winner === 'draw'
                        ? 'تعادل!'
                        : gameState.winner === gameState.mySymbol
                          ? 'فزت بهذه الجولة!'
                          : 'فاز الطرف الآخر بهذه الجولة'}
                    </p>
                    <button
                      type="button"
                      onClick={onXoRematch}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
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
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#111827] dark:text-[#eef2ff]">
                <span>حجر · ورقة · مقص (جولة {gameState.round})</span>
                <span className="text-[#8492a6]" aria-hidden="true">·</span>
                <span className="font-mono text-xs tabular-nums text-[#4b5565] dark:text-[#a8b3cc]">
                  أنت {gameState.scores.self} — المقابل {gameState.scores.stranger}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseGame}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748b] dark:text-[#9aa7c2] hover:text-[#111827] dark:hover:text-[#eef2ff] whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إغلاق</span>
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
                            ? 'bg-[#3b4cca] dark:bg-[#6366f1] border-[#3b4cca] dark:border-[#818cf8] text-white dark:text-[#0b0f19]'
                            : gameState.myPick === null
                              ? 'bg-[#f4f6fa] dark:bg-[#0d111a] border-[#dde3ee] dark:border-[#1f293d] text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca] dark:hover:border-[#818cf8] cursor-pointer'
                              : 'bg-[#f4f6fa]/60 dark:bg-[#0d111a]/60 border-[#dde3ee] dark:border-[#1f293d] text-[#8492a6] cursor-default'
                        }`}
                      >
                        {RPS_LABELS[choice]}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-medium text-[#64748b] dark:text-[#9aa7c2]">
                  {gameState.myPick
                    ? 'تم تسجيل اختيارك سراً — بانتظار المقابل...'
                    : gameState.strangerPicked
                      ? 'المقابل اختار! اختر حركتك الآن'
                      : 'اختر حركتك (تُكشف معاً)'}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#eef2ff]">
                  <span>أنت: <strong>{gameState.myPick ? RPS_LABELS[gameState.myPick] : '—'}</strong></span>
                  <span className="mx-2 text-[#8492a6]" aria-hidden="true">·</span>
                  <span>المقابل: <strong>{gameState.strangerPick ? RPS_LABELS[gameState.strangerPick] : '—'}</strong></span>
                  <span className="mx-2 text-[#8492a6]" aria-hidden="true">·</span>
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#3b4cca] hover:bg-[#303fa8] dark:bg-[#6366f1] dark:hover:bg-[#818cf8] text-white dark:text-[#0b0f19] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>جولة جديدة</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!gameState && !pendingInvite && isOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#eef2ff]">
              <Dices className="w-4 h-4 text-[#3b4cca] dark:text-[#818cf8]" aria-hidden="true" />
              <span>اختر لعبة خفيفة لتغيير الجو:</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onInvite('xo')}
                className="px-3.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs font-bold text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca] dark:hover:border-[#818cf8] transition-colors cursor-pointer"
              >
                إكس أو (X/O)
              </button>
              <button
                type="button"
                onClick={() => onInvite('rps')}
                className="px-3.5 py-1.5 rounded-lg border border-[#dde3ee] dark:border-[#1f293d] bg-[#f4f6fa] dark:bg-[#0d111a] text-xs font-bold text-[#111827] dark:text-[#eef2ff] hover:border-[#3b4cca] dark:hover:border-[#818cf8] transition-colors cursor-pointer"
              >
                حجر · ورقة · مقص
              </button>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="إغلاق قائمة الألعاب"
                className="p-1.5 rounded-lg text-[#64748b] hover:text-[#111827] dark:hover:text-[#eef2ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

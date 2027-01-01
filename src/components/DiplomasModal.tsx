                ) : (
                  <div className="space-y-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3 shadow-inner">
                    <p className="font-ui text-center text-[11px] font-bold text-amber-400">
                      👑 VIP-студия клипов с живой музыкой и золотыми искрами
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const firstWork = items.at(0);
                          const payUrl = await createYookassaPayment({
                            userVkId: firstWork?.poem.author?.vk_id || 'guest',
                            itemType: 'vip_clip',
                            amount: 99,
                            description: `Общий VIP-клип выпуска №${game?.number || 1}`,
                          });
                          window.open(payUrl, '_blank', 'noopener,noreferrer');
                        } catch {
                          onNotify?.('Не удалось открыть оплату. Попробуйте чуть позже.');
                        }
                      }}
                      className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-3 py-2.5 text-xs font-bold text-slate-950 shadow-[0_8px_24px_-4px_rgba(245,158,11,0.6),inset_0_1px_2px_rgba(255,255,255,0.75)] transition hover:-translate-y-0.5"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Общий VIP-клип выпуска (99 ₽)</span>
                    </button>

                    {(prizeWinners.length > 0 ? prizeWinners : items).length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <select
                          value={selectedWinnerId}
                          onChange={(e) => setSelectedWinnerId(e.target.value)}
                          className="input py-1.5 text-xs"
                        >
                          {(prizeWinners.length > 0 ? prizeWinners : items).map((w) => {
                            const name = (editedNames[w.poem.id] ?? w.authorName).trim() || w.authorName;
                            return (
                              <option key={w.poem.id} value={w.poem.id}>
                                {w.place > 0 ? `${w.place} место — ` : ''}
                                {name} (№{w.poem.number})
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const target = items.find((it) => it.poem.id === selectedWinnerId) || items.at(0);
                            const targetName = target
                              ? (editedNames[target.poem.id] ?? target.authorName).trim() || target.authorName
                              : 'победителя';
                            try {
                              const payUrl = await createYookassaPayment({
                                userVkId: target?.poem.author?.vk_id || 'guest',
                                workId: target?.poem.id,
                                itemType: 'vip_clip',
                                amount: 49,
                                description: `Персональный VIP-клип: ${targetName} (Выпуск №${game?.number || 1})`,
                              });
                              window.open(payUrl, '_blank', 'noopener,noreferrer');
                            } catch {
                              onNotify?.('Не удалось открыть оплату. Попробуйте чуть позже.');
                            }
                          }}
                          className="font-ui inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/70 bg-gradient-to-b from-purple-600 to-indigo-700 px-3 py-2.5 text-xs font-bold text-white shadow-[0_6px_18px_-3px_rgba(139,92,246,0.5),inset_0_1px_1px_rgba(255,255,255,0.4)] transition hover:-translate-y-0.5"
                        >
                          <Sparkles className="h-4 w-4 text-amber-300" />
                          <span>Персональный VIP-клип победителя (49 ₽)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default DiplomasModal;

/**
 * Published heads-up push/fold equilibrium: the biggest effective stack (in big
 * blinds, before posting) at which each hand is pushed or called.
 * Source: https://www.holdemresources.net/hune, "No Ante" tab, read on 2026-12-26.
 */
export const SB_PUSHES_UP_TO: Record<string, number> = {
  K2s: 19.3, K2o: 11.6, K5o: 14.2, K8o: 18.0, Q2s: 12.7, Q5o: 8.9, Q8o: 13.0,
  J2s: 8.5, J5s: 14.7, J8o: 13.3, T2s: 6.5, T5s: 11.9, T8o: 17.5, '95s': 14.4,
  '97o': 10.8, '86o': 7.0, '85s': 18.8, '74s': 13.9, '64s': 16.3, '84s': 10.1, '94s': 6.9, '65o': 2.4, '54o': 2.1,
};
export const BB_CALLS_UP_TO: Record<string, number> = {
  '22': 15.0, A2o: 15.8, K2o: 8.1, K2s: 10.7, K5o: 10.2, K8o: 13.8, Q2s: 7.2, Q5s: 8.9,
  Q8o: 9.7, QTo: 15.3, J5s: 6.9, J8s: 10.6, J9o: 9.5, JTo: 12.7, T7s: 7.4, T9o: 8.4,
  '98s': 8.2, '87s': 6.5, '76s': 5.4, '65s': 4.9,
};

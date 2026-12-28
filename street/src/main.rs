//! Solves flops to the river and writes whole hands for the app to play, street by street.
//!
//! street <out dir> [spot id] [flops per spot] [hands per flop]
//!
//! Each hand has both hole cards and the full board fixed. Wherever the player decides, every option
//! is written with its value and followed to the end; the opponent plays the solved strategy with
//! the cards that were dealt.

mod spots;

use postflop_solver::*;
use spots::{Spot, SPOTS};
use std::{fmt::Write as _, fs, time::Instant};

const TARGET: f32 = 0.003; // of the pot: how much either side could still win by changing strategy
const MAX_ITERATIONS: u32 = 600;
const RARE: f32 = 0.003; // a line the whole range almost never takes has no reliable numbers after it

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
    fn pick(&mut self, weights: impl Iterator<Item = f32> + Clone) -> usize {
        let mut x = self.next() * weights.clone().map(f64::from).sum::<f64>();
        let mut last = 0;
        for (i, w) in weights.enumerate() {
            if w > 0.0 {
                last = i;
                x -= f64::from(w);
                if x < 0.0 {
                    break;
                }
            }
        }
        last
    }
}

fn build(spot: &Spot, flop: &str) -> PostFlopGame {
    let sizes = |bets: &str, raises: &str| BetSizeOptions::try_from((bets, raises)).unwrap();
    let tree = TreeConfig {
        initial_state: BoardState::Flop,
        starting_pot: spot.pot,
        effective_stack: spot.behind,
        rake_rate: 0.0,
        rake_cap: 0.0,
        flop_bet_sizes: [sizes(if spot.leads { "33%, 75%" } else { "" }, "2.8x"), sizes("33%, 75%", "2.8x")],
        turn_bet_sizes: [sizes("66%", "2.8x"), sizes("66%", "2.8x")],
        river_bet_sizes: [sizes("50%, 100%", "2.8x"), sizes("50%, 100%", "2.8x")],
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: 1.5,
        force_allin_threshold: 0.2,
        merging_threshold: 0.1,
    };
    let cards = CardConfig {
        range: spot.ranges.map(|r| r.parse().unwrap()),
        flop: flop_from_str(flop).unwrap(),
        turn: NOT_DEALT,
        river: NOT_DEALT,
    };
    PostFlopGame::with_config(cards, ActionTree::new(tree).unwrap()).unwrap()
}

struct Hand {
    hero: usize,
    held: [usize; 2], // index of each player's hand
    turn: Card,
    river: Card,
}

fn code(a: Action) -> (char, i32) {
    match a {
        Action::Fold => ('F', 0),
        Action::Check => ('X', 0),
        Action::Call => ('C', 0),
        Action::Bet(x) => ('B', x),
        Action::Raise(x) => ('R', x),
        Action::AllIn(x) => ('A', x),
        _ => unreachable!(),
    }
}

/// Writes the rest of the hand as JSON. The game is left somewhere below: callers go back by themselves.
fn walk(game: &mut PostFlopGame, hand: &Hand, rng: &mut Rng, out: &mut String) {
    if game.is_terminal_node() {
        out.push('0');
        return;
    }
    if game.is_chance_node() {
        let card = if game.current_board().len() == 3 { hand.turn } else { hand.river };
        game.play(card as usize);
        return walk(game, hand, rng, out);
    }
    let player = game.current_player();
    let actions = game.available_actions();
    let strategy = game.strategy();
    let n = game.private_cards(player).len();
    let mine = hand.held[player];

    if player != hand.hero {
        let choice = rng.pick((0..actions.len()).map(|a| strategy[a * n + mine]));
        let (c, amount) = code(actions[choice]);
        write!(out, "[\"{c}\",{amount},").unwrap();
        game.play(choice);
        walk(game, hand, rng, out);
        out.push(']');
        return;
    }

    game.keep_alive(player, mine);
    game.cache_normalized_weights();
    let ev = game.expected_values_detail(player);
    let equities = game.equity(player);
    let equity = equities[mine];
    let weights = game.normalized_weights(player).to_vec();
    let range_equity = compute_average(&equities, &weights);
    let total: f32 = weights.iter().sum();
    let history = game.history().to_vec();
    write!(out, "{{\"q\":{:.0},\"r\":{:.0},\"o\":[", equity * 100.0, range_equity * 100.0).unwrap();
    for (a, &action) in actions.iter().enumerate() {
        let (c, amount) = code(action);
        let often = (0..n).map(|h| weights[h] * strategy[a * n + h]).sum::<f32>() / total;
        if a > 0 {
            out.push(',');
        }
        write!(out, "[\"{c}\",{amount},{:.0},{:.0},{:.0},", ev[a * n + mine], strategy[a * n + mine] * 100.0, often * 100.0).unwrap();
        if often < RARE && action != Action::Fold {
            out.push_str("null");
        } else {
            game.apply_history(&history);
            game.play(a);
            walk(game, hand, rng, out);
        }
        // How often the opponent's whole range gives up against this bet.
        if often >= RARE && matches!(action, Action::Bet(_) | Action::Raise(_) | Action::AllIn(_)) {
            game.apply_history(&history);
            game.play(a);
            write!(out, ",{:.0}", folds(game) * 100.0).unwrap();
        }
        out.push(']');
    }
    out.push_str("]}");
}

fn folds(game: &mut PostFlopGame) -> f32 {
    let player = game.current_player();
    let Some(fold) = game.available_actions().iter().position(|a| *a == Action::Fold) else { return 0.0 };
    game.cache_normalized_weights();
    let (strategy, weights) = (game.strategy(), game.normalized_weights(player));
    compute_average(&strategy[fold * weights.len()..(fold + 1) * weights.len()], weights)
}

fn deal(game: &mut PostFlopGame, hero: usize, rng: &mut Rng) -> Hand {
    game.back_to_root();
    game.cache_normalized_weights();
    let cards = [game.private_cards(0).to_vec(), game.private_cards(1).to_vec()];
    let mut held = [0; 2];
    held[hero] = rng.pick(game.normalized_weights(hero).iter().copied());
    let (a, b) = cards[hero][held[hero]];
    let other = hero ^ 1;
    let clash = |&(c, d): &(Card, Card)| c == a || c == b || d == a || d == b;
    held[other] = rng.pick(cards[other].iter().zip(game.weights(other)).map(|(h, &w)| if clash(h) { 0.0 } else { w }));
    let mut used: u64 = game.current_board().iter().fold(0, |m, &c| m | 1 << c);
    for p in 0..2 {
        let (c, d) = cards[p][held[p]];
        used |= 1 << c | 1 << d;
    }
    let mut draw = || loop {
        let c = (rng.next() * 52.0) as Card;
        if used & (1 << c) == 0 {
            used |= 1 << c;
            return c;
        }
    };
    Hand { hero, held, turn: draw(), river: draw() }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let out = args.first().expect("street <out dir> [spot id] [flops per spot] [hands per flop]");
    let only = args.get(1).map(String::as_str).unwrap_or("all");
    let flops: usize = args.get(2).map_or(usize::MAX, |x| x.parse().unwrap());
    let hands: usize = args.get(3).map_or(60, |x| x.parse().unwrap());
    fs::create_dir_all(out).unwrap();

    for spot in SPOTS.iter().filter(|s| only == "all" || s.id == only) {
        for (f, flop) in spot.flops.iter().enumerate().take(flops) {
            let path = format!("{out}/{}-{flop}.json", spot.id);
            if fs::metadata(&path).is_ok() {
                continue; // solved before
            }
            let start = Instant::now();
            let mut game = build(spot, flop);
            let mb = game.memory_usage().1 / 1_000_000;
            game.allocate_memory(true);
            let left = solve(&mut game, MAX_ITERATIONS, spot.pot as f32 * TARGET, false);
            let solved = start.elapsed().as_secs_f32();

            // Both sides' values must add up to the pot, or something is wrong with the reading.
            game.cache_normalized_weights();
            let mean = [0, 1].map(|p| compute_average(&game.expected_values(p), game.normalized_weights(p)));
            assert!((mean[0] + mean[1] - spot.pot as f32).abs() < spot.pot as f32 * 0.01, "{mean:?}");

            let mut rng = Rng(0x9e37_79b9_7f4a_7c15 ^ ((f as u64 + 1) << 32) ^ spot.pot as u64 ^ ((spot.stack as u64) << 16));
            let mut json = format!(
                "{{\"spot\":\"{}\",\"flop\":{:?},\"gap\":{:.3},\"mean\":[{:.0},{:.0}],\"hands\":[",
                spot.id, flop_from_str(flop).unwrap(), 100.0 * left / spot.pot as f32, mean[0], mean[1]
            );
            for i in 0..hands {
                let hand = deal(&mut game, i % 2, &mut rng);
                let show = |p: usize| game.private_cards(p)[hand.held[p]];
                let (me, foe) = (show(hand.hero), show(hand.hero ^ 1));
                if i > 0 {
                    json.push(',');
                }
                write!(json, "{{\"h\":{},\"c\":[{},{}],\"v\":[{},{}],\"r\":[{},{}],\"t\":", hand.hero, me.0, me.1, foe.0, foe.1, hand.turn, hand.river).unwrap();
                walk(&mut game, &hand, &mut rng, &mut json);
                json.push('}');
            }
            json.push_str("]}");
            fs::write(&path, &json).unwrap();
            println!("{} {flop}: {mb} MB, solved in {solved:.0}s to {:.2}% of the pot, {} KB", spot.id, 100.0 * left / spot.pot as f32, json.len() / 1000);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A river with a known answer: the nuts or nothing against a hand that only beats a bluff.
    /// Betting the pot, one bet in three is a bluff, and the other side calls half the time.
    #[test]
    fn the_engine_finds_the_textbook_bluffing_frequency() {
        let pot = 1000;
        let bet = |b: &str| BetSizeOptions::try_from((b, "")).unwrap();
        let tree = TreeConfig {
            initial_state: BoardState::River, starting_pot: pot, effective_stack: pot, rake_rate: 0.0, rake_cap: 0.0,
            flop_bet_sizes: [bet(""), bet("")], turn_bet_sizes: [bet(""), bet("")], river_bet_sizes: [bet("100%"), bet("")],
            turn_donk_sizes: None, river_donk_sizes: None, add_allin_threshold: 0.0, force_allin_threshold: 0.0, merging_threshold: 0.0,
        };
        let cards = CardConfig {
            range: ["AA,65s".parse().unwrap(), "KK".parse().unwrap()],
            flop: flop_from_str("AhTc3d").unwrap(), turn: card_from_str("9s").unwrap(), river: card_from_str("2c").unwrap(),
        };
        let mut game = PostFlopGame::with_config(cards, ActionTree::new(tree).unwrap()).unwrap();
        game.allocate_memory(false);
        solve(&mut game, 3000, 0.1, false);
        game.cache_normalized_weights();
        let n = game.private_cards(0).len();
        let (strategy, weights) = (game.strategy(), game.normalized_weights(0).to_vec());
        let aces: Vec<bool> = game.private_cards(0).iter().map(|&(a, b)| a >> 2 == 12 && b >> 2 == 12).collect();
        let bets = |nuts: bool| (0..n).filter(|&h| aces[h] == nuts).map(|h| weights[h] * strategy[n + h]).sum::<f32>();
        let (value, bluff) = (bets(true), bets(false));
        assert!((bluff / (value + bluff) - 1.0 / 3.0).abs() < 0.02, "bluffs {}", bluff / (value + bluff));

        game.play(1);
        game.cache_normalized_weights();
        let m = game.private_cards(1).len();
        let call = (0..m).map(|h| game.strategy()[m + h]).sum::<f32>() / m as f32;
        assert!((call - 0.5).abs() < 0.03, "calls {call}");
    }
}

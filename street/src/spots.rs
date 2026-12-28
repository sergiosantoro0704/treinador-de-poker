//! What is solved: who is in the hand, with what, and on which flops. Chips are in 1/100 of a big blind.
//!
//! The ranges are models written by hand after common tournament strategy. They did not come out of
//! a solver, and the app says so. Everything after the flop is calculated.

pub struct Spot {
    pub id: &'static str,
    pub name: &'static str,
    /// Out of position first: that is the engine's order.
    pub seats: [&'static str; 2],
    pub story: &'static str,
    pub stack: i32,
    pub pot: i32,
    pub behind: i32,
    pub ranges: [&'static str; 2],
    /// Whether the player out of position bets first on the flop. A caller in the big blind checks.
    pub leads: bool,
    pub flops: &'static [&'static str],
}

const BTN_OPEN_30: &str = "22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,54s,A2o+,K8o+,Q9o+,J9o+,T9o";
const BTN_OPEN_20: &str = "22+,A2s+,K3s+,Q6s+,J7s+,T7s+,97s+,86s+,76s,65s,A3o+,K9o+,QTo+,JTo";
const CO_OPEN_40: &str = "22+,A2s+,K4s+,Q7s+,J8s+,T8s+,97s+,86s+,76s,65s,A8o+,A5o,KTo+,QTo+,JTo";

const BB_CALL_BTN_30: &str = "99:0.3,88:0.5,77:0.6,66:0.8,55-22,AJs:0.4,ATs:0.5,A9s:0.7,A8s-A6s,A5s-A4s:0.6,A3s-A2s,\
KQs:0.4,KJs:0.5,KTs:0.6,K9s-K2s,QJs:0.5,QTs:0.6,Q9s-Q2s,JTs:0.5,J9s-J4s,T9s:0.7,T8s-T6s,98s-96s,87s-85s,76s-74s,65s-63s,54s-53s,43s,\
AJo:0.2,ATo:0.5,A9o:0.6,A8o-A2o:0.9,KQo:0.3,KJo:0.6,KTo:0.8,K9o-K7o,QJo:0.7,QTo:0.9,Q9o-Q8o,JTo,J9o-J8o,T9o-T8o,98o-97o:0.8,87o,76o:0.7,65o:0.5";
const BB_CALL_BTN_20: &str = "66:0.3,55:0.3,44-22:0.4,A8s-A6s:0.5,A5s-A2s:0.4,KTs:0.4,K9s-K2s,QJs:0.4,QTs:0.5,Q9s-Q2s,\
JTs:0.4,J9s-J4s,T9s:0.6,T8s-T6s,98s-96s,87s-85s,76s-74s,65s-64s,54s,A6o-A2o:0.5,KJo:0.5,KTo:0.7,K9o-K7o:0.9,QJo:0.6,QTo:0.8,Q9o-Q8o,JTo,J9o-J8o,T9o-T8o,98o,87o:0.8,76o:0.5";
const BB_CALL_CO_40: &str = "99:0.5,88:0.7,77-22,AJs:0.5,ATs:0.6,A9s-A6s,A5s-A4s:0.6,A3s-A2s,KQs:0.5,KJs:0.6,KTs:0.7,K9s-K3s,\
QJs:0.6,QTs:0.7,Q9s-Q5s,JTs:0.6,J9s-J7s,T9s:0.8,T8s-T7s,98s-96s,87s-85s,76s-75s,65s-64s,54s-53s,43s:0.5,\
AQo:0.2,AJo:0.6,ATo:0.8,A9o-A7o,A6o-A2o:0.5,KQo:0.6,KJo:0.9,KTo,K9o:0.8,QJo,QTo,Q9o:0.7,JTo,J9o:0.7,T9o,98o:0.6,87o:0.4";
const BB_3BET_40: &str = "TT+,99:0.4,AQs+,AJs:0.6,ATs:0.4,A5s-A2s:0.5,KQs:0.6,KJs:0.5,KTs:0.4,QJs:0.4,JTs:0.4,T9s:0.3,76s:0.2,65s:0.2,AKo,AQo:0.7,AJo:0.3,KQo:0.4,K5s:0.2,Q9s:0.2";
const BTN_CALL_3BET_40: &str = "QQ:0.1,JJ:0.4,TT:0.7,99-77,66:0.8,55:0.6,44:0.4,AQs:0.6,AJs-A9s,A8s:0.6,A5s:0.6,A4s:0.4,KQs-KTs,QJs-QTs,JTs,T9s,98s:0.8,87s:0.7,76s:0.6,65s:0.4,AQo:0.6,AJo:0.8,ATo:0.3,KQo:0.7,KJo:0.2";

pub const SPOTS: &[Spot] = &[
    Spot {
        id: "btn-bb-30", name: "BTN contra BB, 30bb", seats: ["BB", "BTN"],
        story: "BTN abriu 2,2bb e o BB pagou.",
        stack: 3000, pot: 590, behind: 2780, ranges: [BB_CALL_BTN_30, BTN_OPEN_30], leads: false,
        flops: &["Ks7d2c", "Ah9h4c", "Jc8c5d", "9s6d5s", "Qd4h4s", "Tc7h3d", "AcKd8s", "6h5d2h"],
    },
    Spot {
        id: "btn-bb-20", name: "BTN contra BB, 20bb", seats: ["BB", "BTN"],
        story: "BTN abriu 2,2bb e o BB pagou.",
        stack: 2000, pot: 590, behind: 1780, ranges: [BB_CALL_BTN_20, BTN_OPEN_20], leads: false,
        flops: &["Kh8d3s", "As6c3c", "QsJd4h", "Td9d2c", "7c7s4d", "Jh6s2d", "8h5h3c", "KcTs5c"],
    },
    Spot {
        id: "co-bb-40", name: "CO contra BB, 40bb", seats: ["BB", "CO"],
        story: "CO abriu 2,2bb e o BB pagou.",
        stack: 4000, pot: 590, behind: 3780, ranges: [BB_CALL_CO_40, CO_OPEN_40], leads: false,
        flops: &["Ad7s2h", "Kd9d6s", "Qh8c3h", "JsTd4c", "9c8d3s", "5s5d9h", "7h6h2c", "AsTh6d"],
    },
    Spot {
        id: "3bet-40", name: "Pote de 3-bet, 40bb", seats: ["BB", "BTN"],
        story: "BTN abriu 2,2bb, o BB deu 3-bet para 8bb e o BTN pagou.",
        stack: 4000, pot: 1750, behind: 3200, ranges: [BB_3BET_40, BTN_CALL_3BET_40], leads: true,
        flops: &["Kc8h3d", "Ac7d5s", "Qs9s2d", "Jd7c4h", "Th8d6d", "9h5c2s", "AdQc3h", "6s6h3c"],
    },
];

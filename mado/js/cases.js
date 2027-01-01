/**
 * 事件。at は、部屋ごとの客の番号（どちらも world.js の並び順）。clues は配る順。
 * mado/tools/cases.mjs で見つけたものから選んだ。条件は tests/cloudflare/mado-game.test.js で確かめている。
 */
export const CASES = [
  { at: [5, 3, 4, 2, 0, 1], clues: [
    {"type": "pond", "look": {"hem": "long"}, "pos": 0},
    {"type": "back", "look": {"hat": "tall"}, "pos": 5},
    {"type": "pair", "look": {"hat": "wide"}, "right": {"item": "bag"}, "pos": 1},
    {"type": "letter", "kind": "floor", "who": 4, "other": 0, "pos": 2},
    {"type": "letter", "kind": "above", "who": 2, "other": 5, "pos": 3},
    {"type": "glimpse", "look": {"item": "bag"}, "where": {"thing": "plant"}, "pos": 2},
    {"type": "glimpse", "look": {"hat": "none"}, "where": {"thing": "clock"}, "pos": 0},
    {"type": "glimpse", "look": {"hem": "long"}, "where": {"thing": "plant"}, "pos": 5},
  ] },
  { at: [1, 0, 3, 5, 2, 4], clues: [
    {"type": "pond", "look": {"hat": "none"}, "pos": 3},
    {"type": "back", "look": {"hem": "legs"}, "pos": 5},
    {"type": "pair", "look": {"item": "lamp"}, "right": {"hem": "legs"}, "pos": 4},
    {"type": "letter", "kind": "beside", "who": 3, "other": 0, "pos": 2},
    {"type": "letter", "kind": "floor", "who": 0, "other": 2, "pos": 1},
    {"type": "glimpse", "look": {"hem": "long"}, "where": {"thing": "plant"}, "pos": 2},
    {"type": "glimpse", "look": {"item": "lamp"}, "where": {"frame": "round"}, "pos": 3},
    {"type": "glimpse", "look": {"hat": "wide"}, "where": {"frame": "arch"}, "pos": 4},
  ] },
  { at: [3, 2, 5, 1, 4, 0], clues: [
    {"type": "pond", "look": {"hat": "tall"}, "pos": 3},
    {"type": "back", "look": {"hat": "wide"}, "pos": 0},
    {"type": "pair", "look": {"hem": "legs"}, "right": {"hem": "long"}, "pos": 1},
    {"type": "letter", "kind": "beside", "who": 2, "other": 5, "pos": 1},
    {"type": "letter", "kind": "floor", "who": 0, "other": 5, "pos": 5},
    {"type": "glimpse", "look": {"hem": "long"}, "where": {"thing": "clock"}, "pos": 0},
    {"type": "glimpse", "look": {"hat": "none"}, "where": {"frame": "round"}, "pos": 2},
    {"type": "glimpse", "look": {"item": "bag"}, "where": {"frame": "round"}, "pos": 3},
  ] },
];

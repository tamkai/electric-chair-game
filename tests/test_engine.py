"""ゲームの進行のうち、壊れると対戦が止まる・不公平になる部分のテスト。"""
import time

from party_box import Room
from game import ElectricChairEngine


def start():
    engine, room = ElectricChairEngine(), Room(room_id="T")
    for pid, name in [("P-1", "カイ"), ("P-2", "ミナ")]:
        engine.on_player_join(room, pid, name)
    engine.setup(room)
    engine.process_message(room, "HOST-1", "START_ROUND", {})
    return engine, room, room.game_state


def test_timeout_is_ignored_until_time_is_up():
    engine, room, state = start()
    assert not engine.process_message(room, state.attacker_id, "TIMEOUT", {})
    assert room.phase == "DEFENSE_SELECT"

    state.timer_started_at = time.time() - state.defense_time - 1
    assert engine.process_message(room, "HOST-1", "TIMEOUT", {})
    assert room.phase == "ATTACK_SELECT"
    # 複数の画面から同時に届いても、次の番までは飛ばさない
    assert not engine.process_message(room, state.attacker_id, "TIMEOUT", {})
    assert room.phase == "ATTACK_SELECT"


def test_attacker_never_receives_the_trap_before_the_result():
    engine, room, state = start()
    engine.process_message(room, state.defender_id, "SELECT_CHAIR", {"chair_number": 7})
    trap = lambda who: engine.get_filtered_view(room, who)["game_state"]["trapped_chair"]
    assert trap(state.attacker_id) is None
    assert trap("HOST-1") is None
    assert trap("P-watching") is None
    assert trap(state.defender_id) == 7


def test_player_who_left_is_not_put_in_the_game():
    engine, room = ElectricChairEngine(), Room(room_id="T")
    engine.on_player_join(room, "P-gone", "P-gone")
    engine.on_player_leave(room, "P-gone")
    for pid in ["P-1", "P-2"]:
        engine.on_player_join(room, pid, pid)
    engine.setup(room)
    assert {room.game_state.player1_id, room.game_state.player2_id} == {"P-1", "P-2"}


def lobby():
    engine, room = ElectricChairEngine(), Room(room_id="T")
    for pid in ["P-1", "P-2"]:
        engine.on_player_join(room, pid, pid)
    return engine, room


def test_two_phones_start_when_both_are_ready():
    engine, room = lobby()
    engine.process_message(room, "P-1", "READY", {})
    engine.process_message(room, "P-1", "READY", {})
    engine.process_message(room, "P-watching", "READY", {})
    assert room.phase == "LOBBY"
    engine.process_message(room, "P-2", "READY", {})
    assert room.phase == "TURN_DECIDE"

    room.phase = "GAME_OVER"  # 再戦も2人とも押してから
    engine.process_message(room, "P-2", "READY", {})
    assert room.phase == "GAME_OVER"
    engine.process_message(room, "P-1", "READY", {})
    assert room.phase == "TURN_DECIDE"


def test_phones_cannot_start_while_a_host_screen_is_open():
    engine, room = lobby()
    room.host_client_id = "HOST-1"
    assert not engine.process_message(room, "P-1", "READY", {})
    engine.on_player_leave(room, "HOST-1")
    assert engine.process_message(room, "P-1", "READY", {})


def test_third_person_becomes_a_spectator():
    engine, room = lobby()
    assert not engine.on_player_join(room, "P-3", "P-3")
    engine.setup(room)
    engine.on_player_leave(room, "P-1")
    assert not engine.on_player_join(room, "P-3", "P-3")
    assert engine.on_player_join(room, "P-1", "P-1")

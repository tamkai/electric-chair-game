"""
Electric Chair Game engine.
"""

import random
import time
from typing import Optional

from party_box import BaseGameEngine, Room
from .models import ElectricChairState, RoundResult


class GamePhase:
    """Custom phases for Electric Chair game."""
    LOBBY = "LOBBY"
    SETTING = "SETTING"
    TURN_DECIDE = "TURN_DECIDE"
    DEFENSE_SELECT = "DEFENSE_SELECT"  # 仕掛ける側がイスを選ぶ
    ATTACK_SELECT = "ATTACK_SELECT"    # 座る側がイスを選ぶ
    EXECUTE = "EXECUTE"                # 仕掛ける側が電撃実行ボタンを押す
    RESULT = "RESULT"
    GAME_OVER = "GAME_OVER"


class ElectricChairEngine(BaseGameEngine):
    """
    Electric Chair Game - A psychological battle game for 2 players.

    Flow:
    1. LOBBY - Wait for 2 players
    2. SETTING - Host configures timer settings
    3. TURN_DECIDE - Randomly decide who attacks first (with animation)
    4. DEFENSE_SELECT - Defender chooses which chair to electrify
    5. ATTACK_SELECT - Attacker chooses which chair to sit on
    6. RESULT - Show success/shock result
    7. Repeat 4-6 (swap roles) until win condition
    8. GAME_OVER - Show final results
    """

    MAX_ROUNDS = 16  # 内部ラウンド数（表示は8回 = 16内部ラウンド）
    WIN_SCORE = 40
    MAX_SHOCKS = 3

    def __init__(self):
        super().__init__()
        self.name = "電気イスゲーム"
        self.min_players = 2
        self.max_players = 2

    def setup(self, room: Room) -> None:
        """Initialize game state."""
        players = list(room.get_active_players().values())
        if len(players) < 2:
            return

        # Get timer settings from config
        defense_time = room.get_config("defense_time", 60)
        attack_time = room.get_config("attack_time", 120)

        state = ElectricChairState(
            defense_time=defense_time,
            attack_time=attack_time,
        )
        state.init_chairs()

        # Assign players
        state.player1_id = players[0].player_id
        state.player2_id = players[1].player_id
        state.player1_name = players[0].name
        state.player2_name = players[1].name

        # Randomly decide first attacker
        first_attacker = random.choice([state.player1_id, state.player2_id])
        state.first_attacker_id = first_attacker
        state.attacker_id = first_attacker
        state.defender_id = state.get_opponent_id(first_attacker)

        room.game_state = state
        self._set_ready(room, [])
        room.phase = GamePhase.TURN_DECIDE

    def process_message(
        self,
        room: Room,
        client_id: str,
        msg_type: str,
        payload: dict
    ) -> bool:
        """Handle game-specific messages."""
        if msg_type == "READY":
            return self._handle_ready(room, client_id)

        state: ElectricChairState = room.game_state

        if state is None:
            return False

        # Debug logging
        print(f"[ENGINE] msg_type={msg_type}, phase={room.phase}, client={client_id[:8]}")

        if msg_type == "START_ROUND":
            return self._start_round(room, state)

        if msg_type == "SELECT_CHAIR":
            chair_number = payload.get("chair_number")
            return self._handle_select_chair(room, client_id, chair_number, state)

        if msg_type == "CONFIRM_SELECTION":
            return self._handle_confirm(room, client_id, state)

        if msg_type == "EXECUTE_SHOCK":
            return self._execute_shock(room, client_id, state)

        if msg_type == "CHANGE_SEAT":
            return self._change_seat(room, client_id, state)

        if msg_type == "NEXT_ROUND":
            return self._next_round(room, state)

        if msg_type == "TIMEOUT":
            return self._handle_timeout(room, state)

        return False

    def on_player_join(self, room: Room, player_id: str, name: str) -> bool:
        """2人そろった部屋や対戦中の部屋には、あとから加われない（観戦になる）。"""
        if player_id not in room.players:
            if room.game_state is not None or room.get_player_count() >= self.max_players:
                return False
        return super().on_player_join(room, player_id, name)

    def on_player_leave(self, room: Room, player_id: str) -> bool:
        """親機が閉じられたら、スマホ2台だけの遊び方に戻す。"""
        if room.host_client_id == player_id:
            room.host_client_id = None
        self._set_ready(room, [p for p in room.get_config("ready", []) if p != player_id])
        return super().on_player_leave(room, player_id)

    @staticmethod
    def _set_ready(room: Room, player_ids: list) -> None:
        room.set_config("ready", player_ids)

    def _handle_ready(self, room: Room, client_id: str) -> bool:
        """親機なしの開始と再戦。2人とも準備OKを押したら始まる。"""
        if room.host_client_id or room.phase not in (GamePhase.LOBBY, GamePhase.GAME_OVER):
            return False
        players = room.get_active_players()
        if client_id not in players:
            return False
        ready = [p for p in room.get_config("ready", []) if p in players]
        if client_id not in ready:
            ready.append(client_id)
        self._set_ready(room, ready)
        if len(ready) == len(players) and self.can_start(room)[0]:
            self.setup(room)
        return True

    def _start_round(self, room: Room, state: ElectricChairState) -> bool:
        """Start a new round after turn decide animation."""
        if room.phase != GamePhase.TURN_DECIDE:
            return False

        state.round_number = 1
        state.reset_for_round()
        room.phase = GamePhase.DEFENSE_SELECT
        state.timer_started_at = time.time()
        state.current_timer_duration = state.defense_time

        return True

    def _handle_select_chair(
        self,
        room: Room,
        client_id: str,
        chair_number: int,
        state: ElectricChairState
    ) -> bool:
        """Handle chair selection."""
        if chair_number is None:
            return False

        # Validate chair is available
        if chair_number not in state.get_available_chair_numbers():
            return False

        if room.phase == GamePhase.DEFENSE_SELECT:
            # Only defender can select
            if client_id != state.defender_id:
                return False
            state.trapped_chair = chair_number
            return True

        if room.phase == GamePhase.ATTACK_SELECT:
            # Only attacker can select
            if client_id != state.attacker_id:
                return False
            state.selected_chair = chair_number
            return True

        return False

    def _handle_confirm(
        self,
        room: Room,
        client_id: str,
        state: ElectricChairState
    ) -> bool:
        """Handle selection confirmation."""
        if room.phase == GamePhase.DEFENSE_SELECT:
            if client_id != state.defender_id:
                return False
            if state.trapped_chair is None:
                return False

            state.defender_confirmed = True
            room.phase = GamePhase.ATTACK_SELECT
            state.timer_started_at = time.time()
            state.current_timer_duration = state.attack_time
            return True

        if room.phase == GamePhase.ATTACK_SELECT:
            if client_id != state.attacker_id:
                return False
            if state.selected_chair is None:
                return False

            state.attacker_confirmed = True
            # Move to EXECUTE phase - defender (仕掛ける側) presses the button
            room.phase = GamePhase.EXECUTE
            state.timer_started_at = None  # No timer for execute
            return True

        return False

    def _execute_shock(
        self,
        room: Room,
        client_id: str,
        state: ElectricChairState
    ) -> bool:
        """Handle the shock execution by defender (仕掛ける側)."""
        if room.phase != GamePhase.EXECUTE:
            return False
        # Only defender (仕掛ける側) can execute
        if client_id != state.defender_id:
            return False

        return self._resolve_round(room, state)

    def _change_seat(
        self,
        room: Room,
        client_id: str,
        state: ElectricChairState
    ) -> bool:
        """Handle seat change request - go back to ATTACK_SELECT."""
        if room.phase != GamePhase.EXECUTE:
            return False
        # Only attacker (座る側) can change seat
        if client_id != state.attacker_id:
            return False

        # Reset attacker's selection and go back to ATTACK_SELECT
        state.selected_chair = None
        state.attacker_confirmed = False
        room.phase = GamePhase.ATTACK_SELECT
        state.timer_started_at = time.time()
        state.current_timer_duration = state.attack_time
        return True

    def _handle_timeout(self, room: Room, state: ElectricChairState) -> bool:
        """Handle timer timeout - select random chair."""
        # どの画面からも届くので、本当に時間切れかはサーバーの時計で確かめる
        if state.timer_started_at is None:
            return False
        if time.time() - state.timer_started_at < state.current_timer_duration:
            return False

        available = state.get_available_chair_numbers()
        if not available:
            return False

        random_chair = random.choice(available)

        if room.phase == GamePhase.DEFENSE_SELECT:
            state.trapped_chair = random_chair
            state.defender_confirmed = True
            room.phase = GamePhase.ATTACK_SELECT
            state.timer_started_at = time.time()
            state.current_timer_duration = state.attack_time
            return True

        if room.phase == GamePhase.ATTACK_SELECT:
            state.selected_chair = random_chair
            state.attacker_confirmed = True
            return self._resolve_round(room, state)

        return False

    def _resolve_round(self, room: Room, state: ElectricChairState) -> bool:
        """Resolve the round - check if attacker hit the trap."""
        is_shock = state.selected_chair == state.trapped_chair
        points_gained = 0

        if is_shock:
            # SHOCK! Attacker loses all points
            state.last_result = "shock"
            state.reset_score(state.attacker_id)
            state.add_shock(state.attacker_id)
            # Chair stays
        else:
            # SUCCESS! Attacker gains points
            state.last_result = "success"
            points_gained = state.selected_chair
            state.add_score(state.attacker_id, state.selected_chair)
            state.remove_chair(state.selected_chair)

        # Record round history
        result = RoundResult(
            round_number=state.round_number,
            attacker_id=state.attacker_id,
            chair_number=state.selected_chair,
            is_shock=is_shock,
            points_gained=points_gained,
        )
        state.round_history.append(result)

        room.phase = GamePhase.RESULT

        # Check win conditions
        winner, reason = self._check_win_condition(state)
        if winner:
            state.winner_id = winner
            state.win_reason = reason

        return True

    def _check_win_condition(self, state: ElectricChairState) -> tuple[Optional[str], Optional[str]]:
        """Check if game should end."""
        # 40 points win
        if state.player1_score >= self.WIN_SCORE:
            return state.player1_id, "40点到達"
        if state.player2_score >= self.WIN_SCORE:
            return state.player2_id, "40点到達"

        # 3 shocks lose
        if state.player1_shocks >= self.MAX_SHOCKS:
            return state.player2_id, "電流3回"
        if state.player2_shocks >= self.MAX_SHOCKS:
            return state.player1_id, "電流3回"

        # Only 1 chair left
        available = state.get_available_chairs()
        if len(available) <= 1:
            if state.player1_score > state.player2_score:
                return state.player1_id, "椅子残り1脚"
            elif state.player2_score > state.player1_score:
                return state.player2_id, "椅子残り1脚"
            else:
                # Tie - first attacker wins (arbitrary rule)
                return state.first_attacker_id, "椅子残り1脚（同点）"

        # 8 rounds complete
        if state.round_number >= self.MAX_ROUNDS:
            if state.player1_score > state.player2_score:
                return state.player1_id, "8ラウンド終了"
            elif state.player2_score > state.player1_score:
                return state.player2_id, "8ラウンド終了"
            else:
                return state.first_attacker_id, "8ラウンド終了（同点）"

        # Check if reversal is impossible
        remaining_points = state.get_remaining_points()
        score_diff = abs(state.player1_score - state.player2_score)

        if score_diff > remaining_points:
            if state.player1_score > state.player2_score:
                return state.player1_id, "逆転不可能"
            else:
                return state.player2_id, "逆転不可能"

        return None, None

    def _next_round(self, room: Room, state: ElectricChairState) -> bool:
        """Move to the next round."""
        if room.phase != GamePhase.RESULT:
            return False

        # Check if game is over
        if state.winner_id:
            room.phase = GamePhase.GAME_OVER
            return True

        # Swap roles and start new round
        state.round_number += 1
        state.swap_roles()
        state.reset_for_round()

        room.phase = GamePhase.DEFENSE_SELECT
        state.timer_started_at = time.time()
        state.current_timer_duration = state.defense_time

        return True

    def get_filtered_view(self, room: Room, viewer_id: str) -> dict:
        """Filter state based on viewer role."""
        data = room.get_view(viewer_id)
        state: ElectricChairState = room.game_state

        if state is None:
            return data

        gs = data.get("game_state", {})
        if not gs:
            return data

        # 結果が出るまで、仕掛けた場所は本人にしか送らない（親機や観戦者にも送らない）
        if room.phase in [GamePhase.DEFENSE_SELECT, GamePhase.ATTACK_SELECT, GamePhase.EXECUTE]:
            if viewer_id != state.defender_id:
                gs["trapped_chair"] = None

        # Add convenience fields
        gs["viewer_role"] = None
        if viewer_id == state.attacker_id:
            gs["viewer_role"] = "attacker"
        elif viewer_id == state.defender_id:
            gs["viewer_role"] = "defender"

        # 端末の時計がずれていても残り時間を合わせるための基準
        gs["server_now"] = time.time()

        gs["viewer_is_player1"] = (viewer_id == state.player1_id)

        return data

    def reset_game(self, room: Room) -> None:
        """Reset game to lobby."""
        room.game_state = None
        self._set_ready(room, [])
        room.phase = GamePhase.LOBBY
        for player in room.players.values():
            player.score = 0

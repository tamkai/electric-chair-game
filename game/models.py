"""
Electric Chair Game state models.
"""

from pydantic import BaseModel, Field
from typing import Optional, List


class Chair(BaseModel):
    """A chair in the game."""
    number: int
    is_removed: bool = False


class RoundResult(BaseModel):
    """Result of a single round."""
    round_number: int
    attacker_id: str
    chair_number: int
    is_shock: bool
    points_gained: int  # 0 if shock, chair number if success


class ElectricChairState(BaseModel):
    """State for the Electric Chair game."""

    # Chairs (1-12)
    chairs: List[Chair] = Field(default_factory=list)

    # Player info (set during setup)
    player1_id: Optional[str] = None
    player2_id: Optional[str] = None
    player1_name: str = ""
    player2_name: str = ""
    player1_score: int = 0
    player2_score: int = 0
    player1_shocks: int = 0
    player2_shocks: int = 0

    # Turn management
    round_number: int = 0
    attacker_id: Optional[str] = None
    defender_id: Optional[str] = None
    first_attacker_id: Optional[str] = None

    # Selection state
    trapped_chair: Optional[int] = None
    selected_chair: Optional[int] = None
    defender_confirmed: bool = False
    attacker_confirmed: bool = False

    # Result
    last_result: Optional[str] = None  # "success" or "shock"
    winner_id: Optional[str] = None
    win_reason: Optional[str] = None

    # Round history for scoreboard
    round_history: List[RoundResult] = Field(default_factory=list)

    # Timer settings
    defense_time: int = 60
    attack_time: int = 120

    # Timer state
    timer_started_at: Optional[float] = None
    current_timer_duration: int = 0

    def init_chairs(self):
        """Initialize 12 chairs."""
        self.chairs = [Chair(number=i) for i in range(1, 13)]

    def get_available_chairs(self) -> List[Chair]:
        """Get chairs that haven't been removed."""
        return [c for c in self.chairs if not c.is_removed]

    def get_available_chair_numbers(self) -> List[int]:
        """Get numbers of available chairs."""
        return [c.number for c in self.get_available_chairs()]

    def get_remaining_points(self) -> int:
        """Get total points remaining on the board."""
        return sum(c.number for c in self.get_available_chairs())

    def remove_chair(self, number: int):
        """Remove a chair from play."""
        for chair in self.chairs:
            if chair.number == number:
                chair.is_removed = True
                break

    def reset_for_round(self):
        """Reset state for a new round."""
        self.trapped_chair = None
        self.selected_chair = None
        self.defender_confirmed = False
        self.attacker_confirmed = False
        self.last_result = None
        self.timer_started_at = None

    def swap_roles(self):
        """Swap attacker and defender."""
        self.attacker_id, self.defender_id = self.defender_id, self.attacker_id

    def get_player_score(self, player_id: str) -> int:
        """Get score for a player."""
        if player_id == self.player1_id:
            return self.player1_score
        return self.player2_score

    def get_player_shocks(self, player_id: str) -> int:
        """Get shock count for a player."""
        if player_id == self.player1_id:
            return self.player1_shocks
        return self.player2_shocks

    def add_score(self, player_id: str, points: int):
        """Add score to a player."""
        if player_id == self.player1_id:
            self.player1_score += points
        else:
            self.player2_score += points

    def reset_score(self, player_id: str):
        """Reset a player's score to 0."""
        if player_id == self.player1_id:
            self.player1_score = 0
        else:
            self.player2_score = 0

    def add_shock(self, player_id: str):
        """Add a shock to a player."""
        if player_id == self.player1_id:
            self.player1_shocks += 1
        else:
            self.player2_shocks += 1

    def get_opponent_id(self, player_id: str) -> Optional[str]:
        """Get the opponent's ID."""
        if player_id == self.player1_id:
            return self.player2_id
        return self.player1_id

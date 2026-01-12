"""
Electric Chair Game - Party Box Application

A psychological battle game for 2 players inspired by
the TV show "Wednesday Downtown" (水曜日のダウンタウン).
"""

from pathlib import Path
from party_box import create_app
from game import ElectricChairEngine

# Create the game engine
engine = ElectricChairEngine()

# Create the FastAPI app
app = create_app(
    game_engine=engine,
    title="電気イスゲーム",
    templates_dir=str(Path(__file__).parent / "templates"),
    static_dir=str(Path(__file__).parent / "static"),
)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

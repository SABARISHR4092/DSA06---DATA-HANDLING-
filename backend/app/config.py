import os
from pathlib import Path
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

def load_dotenv_custom(path: Path):
    if not path.exists():
        return
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k not in os.environ:
                os.environ[k] = v

load_dotenv_custom(ENV_PATH)

class Settings(BaseModel):
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8055"))
    DEBUG: bool = os.getenv("DEBUG", "True").lower() in ("true", "1", "yes")
    DEMO_MODE: bool = os.getenv("DEMO_MODE", "False").lower() in ("true", "1", "yes")
    
    DATABASE_PATH: str = os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "earthwatch.db"))
    SAMPLE_CACHE_DIR: str = str(BASE_DIR / "data" / "sample_cache")
    SEVERITY_RULES_PATH: str = str(Path(__file__).resolve().parent / "rules" / "severity_rules.json")
    
    NASA_FIRMS_MAP_KEY: str = os.getenv("NASA_FIRMS_MAP_KEY", "")
    
    INTERVAL_USGS_SECONDS: int = int(os.getenv("INTERVAL_USGS_SECONDS", "60"))
    INTERVAL_FIRMS_SECONDS: int = int(os.getenv("INTERVAL_FIRMS_SECONDS", "1800"))
    INTERVAL_EONET_SECONDS: int = int(os.getenv("INTERVAL_EONET_SECONDS", "900"))
    INTERVAL_GDACS_SECONDS: int = int(os.getenv("INTERVAL_GDACS_SECONDS", "900"))
    INTERVAL_METEO_WEATHER_SECONDS: int = int(os.getenv("INTERVAL_METEO_WEATHER_SECONDS", "1800"))
    INTERVAL_METEO_FLOOD_SECONDS: int = int(os.getenv("INTERVAL_METEO_FLOOD_SECONDS", "3600"))
    INTERVAL_METEO_AQ_SECONDS: int = int(os.getenv("INTERVAL_METEO_AQ_SECONDS", "3600"))

settings = Settings()

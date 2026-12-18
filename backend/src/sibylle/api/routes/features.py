"""The features this machine shows or hides (FEATURE_<NAME>, config.py), for the interface to
leave the hidden ones out."""

from fastapi import APIRouter

from sibylle.api.schemas import Features
from sibylle.config import get_settings

router = APIRouter(tags=["features"])


@router.get("/features")
async def get_features() -> Features:
    return Features(wheel=get_settings().feature_wheel)

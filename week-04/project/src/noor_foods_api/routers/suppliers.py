from typing import Any

from fastapi import APIRouter

from .. import crud
from ..dependencies import SessionDep
from ..models import SupplierRead

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


@router.get("", response_model=list[SupplierRead])
def list_suppliers(session: SessionDep) -> Any:
    return crud.list_suppliers(session)

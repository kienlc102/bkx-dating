import io
import os
from datetime import date
from math import asin, cos, radians, sin, sqrt
from typing import Annotated, Literal
from zoneinfo import ZoneInfo
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import Integer, and_, cast, literal, select, union_all
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, insert
from sqlalchemy import Text
from sqlalchemy.orm import aliased

from app.auth import Account, DB
from app.models import Profile, Reaction, User

router = APIRouter()
School = Literal["HUST", "HUCE", "NEU"]
Gender = Literal["Nữ", "Nam", "Phi nhị nguyên", "Khác"]
Purpose = Literal["Mối quan hệ nghiêm túc", "Tìm hiểu trước", "Kết bạn", "Chưa xác định"]
Interest = Literal["Cà phê", "Nhiếp ảnh", "Âm nhạc", "Đọc sách", "Chạy bộ", "Vẽ", "Du lịch", "Phim ảnh"]
Frequency = Literal["Không", "Thỉnh thoảng", "Thường xuyên"]
Children = Literal["Chưa có", "Đã có"]
WantChildren = Literal["Muốn", "Không muốn", "Chưa chắc"]
CAMPUS = {
    "HUST": (21.005527, 105.843540),
    "HUCE": (21.003304, 105.843209),
    "NEU": (21.000028, 105.843009),
}
IMAGE_LIMIT = 4 * 1024 * 1024


def local_today() -> date:
    return datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()


def age_on(birth: date, today: date) -> int:
    return today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))


def years_before(today: date, years: int) -> date:
    try:
        return today.replace(year=today.year - years)
    except ValueError:
        return today.replace(year=today.year - years, day=28)


def nearby_campuses(origin: School, maximum: float) -> list[str]:
    latitude, longitude = map(radians, CAMPUS[origin])
    matches = []
    for school, location in CAMPUS.items():
        lat, lon = map(radians, location)
        arc = sin((lat - latitude) / 2) ** 2 + cos(latitude) * cos(lat) * sin((lon - longitude) / 2) ** 2
        if 12742 * asin(sqrt(arc)) <= maximum:
            matches.append(school)
    return matches


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    interests: list[Interest] = Field(default_factory=list, max_length=8)
    gender: Gender | None = None
    lookingFor: Gender | None = None
    purpose: Purpose | None = None
    smoking: Frequency | None = None
    drinking: Frequency | None = None
    children: Children | None = None
    wantChildren: WantChildren | None = None
    height: int | None = Field(None, ge=100, le=250)


class ProfileInput(Details):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]
    birth: date


class Filters(BaseModel):
    schools: list[School] = Field(default_factory=list, max_length=3)
    minAge: int | None = Field(None, ge=18, le=120)
    maxAge: int | None = Field(None, ge=18, le=120)
    origin: School | None = None
    distance: float | None = Field(None, ge=0, le=20, allow_inf_nan=False)
    interests: list[Interest] = Field(default_factory=list, max_length=8)
    gender: list[Gender] = Field(default_factory=list, max_length=4)
    purpose: list[Purpose] = Field(default_factory=list, max_length=4)
    smoking: list[Frequency] = Field(default_factory=list, max_length=3)
    drinking: list[Frequency] = Field(default_factory=list, max_length=3)
    children: list[Children] = Field(default_factory=list, max_length=2)
    wantChildren: list[WantChildren] = Field(default_factory=list, max_length=3)
    minHeight: int | None = Field(None, ge=100, le=250)
    maxHeight: int | None = Field(None, ge=100, le=250)
    after: int = Field(0, ge=0, le=2147483647)
    limit: int = Field(12, ge=1, le=30)

    @model_validator(mode="after")
    def valid_ranges(self):
        if self.minAge and self.maxAge and self.maxAge < self.minAge:
            raise ValueError("Khoảng tuổi không hợp lệ.")
        if self.minHeight and self.maxHeight and self.maxHeight < self.minHeight:
            raise ValueError("Khoảng chiều cao không hợp lệ.")
        if self.distance is not None and self.origin is None:
            raise ValueError("Chọn trường xuất phát để tính khoảng cách giữa các trường.")
        return self


def safe_card(row, today: date) -> dict:
    private_fields = {"lookingFor"}
    return {
        "id": row.id, "name": row.name, "age": age_on(row.birth, today), "school": row.school,
        "verified": row.verified, "hasPhoto": row.has_photo,
        **{key: value for key, value in Details.model_validate(row.details).model_dump().items()
           if key not in private_fields and value is not None and value != "" and value != []},
    }


def real_profiles():
    return (
        select(
            Profile.user_id.label("id"), Profile.name, Profile.birth, Profile.details, User.school,
            User.email_verified_at.is_not(None).label("verified"), Profile.photo.is_not(None).label("has_photo"),
        )
        .join(User, User.id == Profile.user_id)
        .where(User.email_verified_at.is_not(None), User.school.in_(CAMPUS.keys()))
    )


def demo_profiles(today: date):
    samples = [
        (1, "Mai Anh", 21, "NEU", {"gender": "Nữ", "purpose": "Tìm hiểu trước", "interests": ["Cà phê", "Nhiếp ảnh"], "smoking": "Không", "children": "Chưa có", "bio": "Mình thích đi tìm quán cà phê mới và chụp lại những góc phố nhỏ của Hà Nội."}),
        (2, "Minh Quân", 22, "HUST", {"gender": "Nam", "purpose": "Kết bạn", "interests": ["Chạy bộ", "Âm nhạc"], "height": 174, "drinking": "Thỉnh thoảng", "bio": "Cuối tuần thường chạy quanh hồ hoặc rủ bạn đi ăn bún chả."}),
        (3, "Phương Linh", 20, "HUCE", {"gender": "Nữ", "purpose": "Mối quan hệ nghiêm túc", "interests": ["Vẽ", "Đọc sách"], "smoking": "Không", "wantChildren": "Chưa chắc", "bio": "Thích vẽ, đi triển lãm và tìm những cuốn sách cũ."}),
    ]
    return union_all(*[
        select(
            literal(identifier).label("id"), literal(name).label("name"), literal(years_before(today, age)).label("birth"),
            literal(details, JSONB).label("details"), literal(school).label("school"),
            literal(False).label("verified"), literal(False).label("has_photo"),
        ) for identifier, name, age, school, details in samples
    ])


def filtered_page(db: DB, source, filters: Filters, today: date):
    row = source.subquery().c
    query = select(row).where(row.id > filters.after, row.birth <= years_before(today, filters.minAge or 18))
    if filters.maxAge is not None:
        query = query.where(row.birth > years_before(today, filters.maxAge + 1))
    if filters.schools:
        query = query.where(row.school.in_(filters.schools))
    if filters.distance is not None:
        query = query.where(row.school.in_(nearby_campuses(filters.origin, filters.distance)))
    for key in ("gender", "purpose", "smoking", "drinking", "children", "wantChildren"):
        choices = getattr(filters, key)
        if choices:
            query = query.where(row.details[key].astext.in_(choices))
    if filters.interests:
        query = query.where(row.details["interests"].has_any(cast(filters.interests, ARRAY(Text))))
    height = cast(row.details["height"].astext, Integer)
    if filters.minHeight is not None:
        query = query.where(height >= filters.minHeight)
    if filters.maxHeight is not None:
        query = query.where(height <= filters.maxHeight)
    rows = db.execute(query.order_by(row.id).limit(filters.limit + 1)).all()
    page = rows[:filters.limit]
    return {
        "items": [safe_card(item, today) for item in page],
        "next": page[-1].id if len(rows) > filters.limit else None,
    }


def active_profile(user: Account, db: DB) -> Profile:
    profile = db.get(Profile, user.id)
    if profile is None or age_on(profile.birth, local_today()) < 18:
        raise HTTPException(403, "Bạn cần hoàn tất hồ sơ đủ 18 tuổi.")
    return profile


Viewer = Annotated[Profile, Depends(active_profile)]


@router.post("/discover")
def discover(filters: Filters, viewer: Viewer, db: DB):
    seen = select(Reaction.target_id).where(Reaction.user_id == viewer.user_id)
    source = real_profiles().where(Profile.user_id != viewer.user_id, Profile.user_id.not_in(seen))
    return filtered_page(db, source, filters, local_today())


@router.post("/demo/discover")
def demo_discover(filters: Filters, db: DB):
    if os.getenv("BKX_ENV") != "development" or os.getenv("BKX_DEMO_MODE") != "true":
        raise HTTPException(404)
    today = local_today()
    return filtered_page(db, demo_profiles(today), filters, today)


def profile_card(db: DB, source, profile_id: int):
    today = local_today()
    profile = source.subquery().c
    result = db.execute(
        select(profile).where(profile.id == profile_id, profile.birth <= years_before(today, 18))
    ).first()
    if result is None:
        raise HTTPException(404, "Không tìm thấy hồ sơ.")
    return safe_card(result, today)


@router.get("/profiles/{profile_id}")
def public_profile(profile_id: int, viewer: Viewer, db: DB):
    if profile_id == viewer.user_id:
        raise HTTPException(404, "Xem hồ sơ của bạn trong mục Hồ sơ.")
    return profile_card(db, real_profiles(), profile_id)


@router.get("/demo/profiles/{profile_id}")
def demo_public_profile(profile_id: int, db: DB):
    if os.getenv("BKX_ENV") != "development" or os.getenv("BKX_DEMO_MODE") != "true":
        raise HTTPException(404)
    return profile_card(db, demo_profiles(local_today()), profile_id)


@router.get("/profile")
def own_profile(user: Account, db: DB):
    profile = db.get(Profile, user.id)
    return {
        "school": user.school,
        "profile": {
            "name": profile.name, "birth": profile.birth, **profile.details,
            "hasPhoto": profile.photo is not None,
        } if profile else None,
    }


@router.put("/profile")
def save_profile(payload: ProfileInput, user: Account, db: DB):
    if payload.birth.year < 1900 or age_on(payload.birth, local_today()) < 18:
        raise HTTPException(422, "Bạn phải đủ 18 tuổi và nhập năm sinh từ 1900.")
    values = payload.model_dump(exclude={"birth", "name"}, exclude_none=True)
    statement = insert(Profile).values(user_id=user.id, birth=payload.birth, name=payload.name, details=values)
    db.execute(statement.on_conflict_do_update(index_elements=[Profile.user_id], set_={
        "birth": statement.excluded.birth, "name": statement.excluded.name, "details": statement.excluded.details,
    }))
    db.commit()
    return {"saved": True}


@router.put("/profile/photo", status_code=204)
async def upload_photo(request: Request, viewer: Viewer, db: DB):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > IMAGE_LIMIT:
            raise HTTPException(413, "Ảnh vượt quá 4 MB.")
        data.extend(chunk)
    from starlette.concurrency import run_in_threadpool
    await run_in_threadpool(store_photo, data, viewer, db)


def store_photo(data: bytearray, viewer: Profile, db: DB):
    output = io.BytesIO()
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
            if source.width * source.height > 16_000_000 or getattr(source, "is_animated", False):
                raise HTTPException(422, "Hãy chọn ảnh tĩnh tối đa 16 megapixel.")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((1200, 1200))
            clean = Image.new("RGB", image.size)
            clean.paste(image)
            clean.save(output, "JPEG", quality=85, optimize=True)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Ảnh phải là JPEG, PNG hoặc WebP hợp lệ.") from None
    viewer.photo = output.getvalue()
    db.commit()


@router.delete("/profile/photo", status_code=204)
def remove_photo(viewer: Viewer, db: DB):
    viewer.photo = None
    db.commit()


@router.get("/profiles/{profile_id}/photo")
def photo(profile_id: int, viewer: Viewer, db: DB):
    entry = db.execute(
        select(Profile.photo, Profile.birth).join(User, User.id == Profile.user_id)
        .where(Profile.user_id == profile_id, User.email_verified_at.is_not(None), User.school.in_(CAMPUS.keys()))
    ).first()
    if not entry or entry.photo is None or age_on(entry.birth, local_today()) < 18:
        raise HTTPException(404)
    return Response(entry.photo, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


class ReactionInput(BaseModel):
    liked: bool


@router.put("/profiles/{profile_id}/reaction", status_code=204)
def react(profile_id: int, payload: ReactionInput, viewer: Viewer, db: DB):
    target = db.scalar(real_profiles().with_only_columns(Profile.birth).where(Profile.user_id == profile_id))
    if target is None or profile_id == viewer.user_id or age_on(target, local_today()) < 18:
        raise HTTPException(404, "Không tìm thấy hồ sơ.")
    stmt = insert(Reaction).values(user_id=viewer.user_id, target_id=profile_id, liked=payload.liked)
    db.execute(stmt.on_conflict_do_nothing())
    db.commit()


@router.get("/connections")
def connections(viewer: Viewer, db: DB, after: Annotated[int, Query(ge=0)] = 0):
    incoming = aliased(Reaction)
    mutual = (
        select(Reaction.target_id)
        .join(incoming, and_(incoming.user_id == Reaction.target_id, incoming.target_id == Reaction.user_id))
        .where(Reaction.user_id == viewer.user_id, Reaction.liked.is_(True), incoming.liked.is_(True))
    )
    return filtered_page(db, real_profiles().where(Profile.user_id.in_(mutual)), Filters(after=after), local_today())

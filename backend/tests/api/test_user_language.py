"""A user's own UI language (EN/FR).

Null means they never chose, so the dashboard can fall back to the browser's
language. It is self-edit only: an admin editing someone else cannot set it.
"""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from uuid import uuid4

from app.api import users as users_router
from app.core.auth import get_current_user
from app.core.config import settings
from app.core.security import get_password_hash
from app.database import Base, get_db
from app.models.organization import Organization
from app.models.permission import Permission, DEFAULT_AGENT_ROLE_PERMISSIONS
from app.models.role import Role
from app.models.user import User
from tests.conftest import engine, TestingSessionLocal, create_tables

users_router.HAS_ENTERPRISE = False

app = FastAPI()
app.include_router(
    users_router.router, prefix=f"{settings.API_V1_STR}/users", tags=["users"]
)

ALL_PERMISSION_NAMES = [name for name, _ in Permission.default_permissions()]


@pytest.fixture(scope="function")
def db():
    Base.metadata.drop_all(bind=engine)
    create_tables()
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def organization(db) -> Organization:
    org = Organization(id=uuid4(), name="Lang Org", domain="lang.test")
    db.add(org)
    db.commit()
    return org


@pytest.fixture
def permissions(db) -> dict:
    rows = {}
    for name in ALL_PERMISSION_NAMES:
        perm = Permission(name=name, description=name)
        db.add(perm)
        rows[name] = perm
    db.commit()
    return rows


def make_user(db, organization, permissions, email, granted) -> User:
    role = Role(name=f"role-{email}", organization_id=organization.id, is_default=False)
    role.permissions = [permissions[n] for n in granted]
    db.add(role)
    db.commit()
    user = User(
        id=uuid4(), email=email, full_name=email,
        hashed_password=get_password_hash("x"), organization_id=organization.id,
        role_id=role.id, is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def admin(db, organization, permissions) -> User:
    return make_user(db, organization, permissions, "admin@example.com", ALL_PERMISSION_NAMES)


@pytest.fixture
def agent(db, organization, permissions) -> User:
    """No manage_users: only what a fresh org's Agent role holds."""
    return make_user(
        db, organization, permissions, "agent@example.com", DEFAULT_AGENT_ROLE_PERMISSIONS
    )


def client_as(db, user) -> TestClient:
    async def override_current_user():
        return user

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = override_current_user
    return TestClient(app)


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()


def test_new_user_language_is_null(db, admin):
    response = client_as(db, admin).get(f"{settings.API_V1_STR}/users/me")
    assert response.status_code == 200
    assert response.json()["language"] is None


def test_patch_me_sets_language_fr(db, admin):
    response = client_as(db, admin).patch(
        f"{settings.API_V1_STR}/users/me", json={"language": "FR"}
    )
    assert response.status_code == 200
    assert response.json()["language"] == "FR"
    db.refresh(admin)
    assert admin.language.value == "FR"


def test_patch_me_rejects_unknown_language(db, admin):
    response = client_as(db, admin).patch(
        f"{settings.API_V1_STR}/users/me", json={"language": "DE"}
    )
    assert response.status_code == 422


def test_patch_me_language_does_not_require_admin_permission(db, agent):
    response = client_as(db, agent).patch(
        f"{settings.API_V1_STR}/users/me", json={"language": "FR"}
    )
    assert response.status_code == 200
    assert response.json()["language"] == "FR"


def test_put_user_ignores_language(db, admin, agent):
    response = client_as(db, admin).put(
        f"{settings.API_V1_STR}/users/{agent.id}",
        json={"full_name": "Renamed", "language": "FR"},
    )
    assert response.status_code == 200
    assert response.json()["full_name"] == "Renamed"
    assert response.json()["language"] is None
    db.refresh(agent)
    assert agent.language is None


def test_saved_language_comes_back_from_me_and_login(db, admin):
    c = client_as(db, admin)
    assert c.patch(f"{settings.API_V1_STR}/users/me", json={"language": "FR"}).status_code == 200
    me = c.get(f"{settings.API_V1_STR}/users/me")
    assert me.json()["language"] == "FR"
    login = c.post(
        f"{settings.API_V1_STR}/users/login",
        data={"username": admin.email, "password": "x"},
    )
    assert login.status_code == 200, login.text
    assert login.json()["user"]["language"] == "FR"

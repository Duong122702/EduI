import uuid
from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.api.deps import verify_email_unique
from src.app.constant.codes import UserCodes, UserSessionCodes
from src.app.constant.messages import UserMessages, UserSessionMessages
from src.app.core.config import settings
from src.app.core.exceptions import CustomAPIException
from src.app.core.security import (
    create_access_token,
    create_refresh_token,
    create_verify_email_token,
    hashed_password,
    verify_password,
    verify_refresh_token,
)
from src.app.crud.crud_user import user_crud
from src.app.crud.crud_usersessions import UserSessionCRUD, user_session_crud
from src.app.model.user import User
from src.app.schemas.user.CreateUser import CreateUser
from src.app.schemas.user.RefreshSchema import RefreshSchema
from src.app.schemas.user.response.UserLoginResponse import UserLoginResponse
from src.app.schemas.user.UserLogin import UserLogin
from src.app.schemas.user_session.UserSessionCreate import UserSessionCreate


class UserService:
    async def register_user(self, user_data: CreateUser, db: AsyncSession) -> str:
        existing_user = await verify_email_unique(user_data, db)
        if existing_user:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=UserCodes.ALREADY_EXISTS,
                message=UserMessages.ALREADY_EXISTS,
            )
        hashed_password_value = hashed_password(user_data.password)
        user = await user_crud.create_user(user_data, hashed_password_value, db)
        verify_token = create_verify_email_token(
            subject=user.id, expires_delta=timedelta(minutes=30)
        )
        return verify_token

    async def verify_email(self, token: str, db: AsyncSession) -> None:
        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
            user_id_str: str | None = payload.get("sub")

        except jwt.PyJWTError:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code=UserCodes.INVALID_TOKEN,
                message=UserMessages.INVALID_TOKEN,
            ) from None

        if not user_id_str:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code=UserCodes.INVALID_TOKEN,
                message=UserMessages.INVALID_TOKEN,
            )
        try:
            user_id = UUID(user_id_str)
        except ValueError:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code=UserCodes.INVALID_TOKEN,
                message=UserMessages.INVALID_TOKEN,
            ) from None
        user = await user_crud.get_user_by_id(user_id, db)
        if not user:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code=UserCodes.INVALID_TOKEN,
                message=UserMessages.INVALID_TOKEN,
            )
        await user_crud.active_user(user_id, db)

    async def login_user(
        self,
        user_data: UserLogin,
        isKeepLogin: bool | None,
        db: AsyncSession,
    ) -> UserLoginResponse:
        user = await user_crud.get_user_by_email(user_data.email, db)
        if not user:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code=UserCodes.USER_NOT_FOUND,
                message=UserMessages.USER_NOT_FOUND,
            )
        if user.is_verified is False:
            raise CustomAPIException(
                status_code=status.HTTP_403_FORBIDDEN,
                code=UserCodes.USER_NOT_VERIFIED,
                message=UserMessages.USER_NOT_VERIFIED,
            )
        if not verify_password(user_data.password, user.hashed_password):
            raise CustomAPIException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                code=UserCodes.INVALID_CREDENTIALS,
                message=UserMessages.INVALID_CREDENTIALS,
            )
        # Generate access token and refresh token
        access_token = create_access_token(subject=user.id)
        new_refresh_token = None
        if isKeepLogin:
            new_refresh_token = create_refresh_token(subject=user.id)
        session_expires_days = 30 if isKeepLogin else 1
        session_data = UserSessionCreate(
            user_id=user.id,
            refresh_token=new_refresh_token,
            expires_at=datetime.now(UTC) + timedelta(days=session_expires_days),
        )
        crud = UserSessionCRUD()
        await crud.register_user_session(session_data=session_data, db=db)
        return UserLoginResponse(
            access_token=access_token,
            refresh_token=new_refresh_token if isKeepLogin else None,
        )

    async def get_profile(
        self,
        user_id: UUID,
        ip_address: str,
        user_agent: str,
        db: AsyncSession,
    ) -> User:
        user = await user_crud.get_user_by_id(user_id, db)
        if user is None:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code=UserCodes.USER_NOT_FOUND,
                message=UserMessages.USER_NOT_FOUND,
            )
        user_session = await user_session_crud.get_user_session_by_id(user_id, db)
        if user_session is None:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code=UserSessionCodes.USER_SESSION_NOT_FOUND,
                message=UserSessionMessages.USER_SESSION_NOT_FOUND,
            )
        user_session.user_agent = user_agent
        user_session.ip_address = ip_address
        await db.commit()
        return user

    async def logout(
        self,
        refresh_token: str,
        db: AsyncSession,
    ) -> None:
        user_id = verify_refresh_token(refresh_token)
        if user_id is None:
            return
        session_record = await user_session_crud.get_user_session(refresh_token, db)
        if (
            session_record
            and str(session_record.user_id) == user_id
            and not session_record.is_revoked
        ):
            session_record.is_revoked = True
            db.add(session_record)
            await db.commit()

    async def refresh_session(
        self,
        refresh_token: str,
        ip_address: str,
        user_agent: str,
        db: AsyncSession,
    ) -> RefreshSchema:
        # 1. Giải mã JWT và xác thực cơ bản
        user_id = verify_refresh_token(refresh_token)
        if user_id is None:
            raise CustomAPIException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code=UserCodes.INVALID_TOKEN,
                message=UserMessages.INVALID_TOKEN,
            )
        user_id_uuid = uuid.UUID(user_id)

        # 2. Kiểm tra DB
        session_record = await user_session_crud.get_user_session(refresh_token, db)
        if not session_record:
            raise CustomAPIException(
                status_code=401,
                code="SESSION_NOT_FOUND",
                message="Phiên không tồn tại.",
            )

        # 3. Phát hiện Replay Attack
        if session_record.is_revoked:
            await user_session_crud.revoke_all_user_sessions(
                user_id=user_id_uuid, db=db
            )
            await db.commit()
            raise CustomAPIException(
                status_code=401,
                code="REPLAY_ATTACK",
                message="Phát hiện truy cập đáng ngờ. Hủy toàn bộ phiên.",
            )

        # 4. Kiểm tra hết hạn trong DB
        if session_record.expires_at < datetime.now(UTC):
            raise CustomAPIException(
                status_code=401, code="TOKEN_EXPIRED", message="Phiên đã hết hạn."
            )

        # 5. Xoay vòng token: Vô hiệu hóa cái cũ
        session_record.is_revoked = True
        db.add(session_record)

        # 6. Tạo cặp token mới
        new_access_token = create_access_token(subject=str(user_id_uuid))
        new_refresh_token = create_refresh_token(subject=str(user_id_uuid))

        new_expires_at = datetime.now(UTC) + timedelta(
            minutes=settings.REFRESH_TOKEN_EXPIRE_MINUTES
        )
        # 7. Lưu session mới vào DB
        await user_session_crud.register_user_session(
            UserSessionCreate(
                user_id=user_id_uuid,
                refresh_token=new_refresh_token,
                ip_address=ip_address,
                user_agent=user_agent,
                expires_at=new_expires_at,
            ),
            db,
        )
        await db.commit()

        # Trả về cả 2 token cho tầng Route xử lý tiếp
        return RefreshSchema(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            expires_at=new_expires_at,
        )


user_service = UserService()

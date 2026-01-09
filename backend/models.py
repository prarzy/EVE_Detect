"""
Database models for EVE_Detect
"""
from sqlalchemy import Column, Integer, String, DateTime, Text, Float, Boolean, LargeBinary, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String)
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    predictions = relationship("Prediction", back_populates="user", cascade="all, delete-orphan")
    chat_history = relationship("ChatHistory", back_populates="user", cascade="all, delete-orphan")


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    cancer_type = Column(String, nullable=False)  # breast, cervical, lung
    prediction = Column(String, nullable=False)  # Benign, Malignant, etc.
    confidence = Column(Float, nullable=False)
    raw_score = Column(Float)
    probabilities = Column(Text)  # JSON string for multi-class
    
    # Image storage (store as base64 or binary)
    image_data = Column(LargeBinary)  # Stores actual image bytes
    image_filename = Column(String)
    image_content_type = Column(String)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    # deleted_at = Column(DateTime(timezone=True), nullable=True)  # Temporarily commented - will add via migration

    # Relationships
    user = relationship("User", back_populates="predictions")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    role = Column(String, nullable=False)  # user or assistant
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="chat_history")


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True)
    avatar_image_data = Column(LargeBinary)
    avatar_content_type = Column(String)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User")

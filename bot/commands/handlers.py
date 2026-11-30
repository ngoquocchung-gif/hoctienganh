from aiogram import Router
from .home import router as home_router
from .lesson import router as lesson_router
from .speaking import router as speaking_router
from .writing import router as writing_router
from .listening import router as listening_router
from .roleplay import router as roleplay_router
from .vocab import router as vocab_router
from .grammar import router as grammar_router
from .quiz import router as quiz_router
from .settings import router as settings_router
from .vip import router as vip_router
from .chat import router as chat_router
from .admin import router as admin_router
from .review import router as review_router
from .vocab6000 import router as vocab6000_router

router = Router()


router.include_router(home_router)
router.include_router(lesson_router)
router.include_router(speaking_router)
router.include_router(writing_router)
router.include_router(listening_router)
router.include_router(roleplay_router)
router.include_router(vocab6000_router)
router.include_router(vocab_router)
router.include_router(grammar_router)
router.include_router(quiz_router)
router.include_router(settings_router)
router.include_router(vip_router)
router.include_router(review_router)


router.include_router(admin_router)
router.include_router(chat_router)

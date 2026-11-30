class TelegramAPIError(Exception):
    def __init__(self, message='', *a, **k):
        super().__init__(message)
        self.message = message


class TelegramBadRequest(TelegramAPIError):
    pass


class TelegramNetworkError(TelegramAPIError):
    pass


class TelegramForbiddenError(TelegramAPIError):
    pass


class TelegramNotFound(TelegramAPIError):
    pass


class TelegramRetryAfter(TelegramAPIError):
    retry_after = 1


class SkipHandler(Exception):
    pass

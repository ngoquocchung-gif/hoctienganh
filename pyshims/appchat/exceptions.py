class ChatAPIError(Exception):
    def __init__(self, message='', *a, **k):
        super().__init__(message)
        self.message = message


class ChatBadRequest(ChatAPIError):
    pass


class ChatNetworkError(ChatAPIError):
    pass


class ChatForbiddenError(ChatAPIError):
    pass


class ChatNotFound(ChatAPIError):
    pass


class ChatRetryAfter(ChatAPIError):
    retry_after = 1


class SkipHandler(Exception):
    pass

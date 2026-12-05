class AINotConfigured(Exception):
    """Raised when a requested provider has no credentials."""


class AIProviderError(Exception):
    """Raised when a configured provider returns an error."""

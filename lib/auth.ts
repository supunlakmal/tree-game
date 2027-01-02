import "./storage";

const USERNAME_STORAGE_KEY = 'game_username'

/**
 * Validates username format
 * Rules: 3-20 characters, alphanumeric, underscores, and hyphens only
 */
export function validateUsername(username: string): { valid: boolean; error?: string } {
  const trimmed = username.trim()

  if (trimmed.length < 3) {
    return { valid: false, error: 'Username must be at least 3 characters' }
  }

  if (trimmed.length > 20) {
    return { valid: false, error: 'Username must be 20 characters or less' }
  }

  const validPattern = /^[a-zA-Z0-9_-]+$/
  if (!validPattern.test(trimmed)) {
    return { valid: false, error: 'Username can only contain letters, numbers, underscores, and hyphens' }
  }

  return { valid: true }
}

/**
 * Gets the stored username from localStorage
 */
export function getStoredUsername(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(USERNAME_STORAGE_KEY)
}

/**
 * Saves username to localStorage
 */
export function setStoredUsername(username: string): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(USERNAME_STORAGE_KEY, username)
}

/**
 * Removes username from localStorage
 */
export function clearStoredUsername(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(USERNAME_STORAGE_KEY)
}

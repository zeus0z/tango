import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

import { MemoryRouter } from 'react-router-dom'

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock({}) }
})
vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'a@b.c' }, logout: vi.fn() }),
}))
vi.mock('@/features/progress', () => ({ ResetProgressSection: () => null }))
vi.mock('@/features/cards/utils/speak', () => ({ playVoicePreview: vi.fn() }))

import AccountPage from './AccountPage'
import { playVoicePreview } from '@/features/cards/utils/speak'
import { useAppStore } from '@/lib/store'

function setup() {
  return render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  )
}

describe('AccountPage voice picker', () => {
  beforeEach(() => {
    localStorage.clear()
    useAppStore.setState({ voice: 'male' })
    vi.mocked(playVoicePreview).mockClear()
  })

  it('renders the radiogroup with Masculina checked by default', () => {
    setup()
    expect(screen.getByRole('radiogroup', { name: 'Voz da pronúncia' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Masculina' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Feminina' })).toHaveAttribute('aria-checked', 'false')
  })

  it('selects Feminina on click, persists it and plays the preview', () => {
    setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Feminina' }))
    expect(screen.getByRole('radio', { name: 'Feminina' })).toHaveAttribute('aria-checked', 'true')
    expect(localStorage.getItem('tango-voice')).toBe('female')
    expect(playVoicePreview).toHaveBeenCalledWith('female')
  })

  it('replays the preview when clicking the selected voice', () => {
    setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Masculina' }))
    expect(playVoicePreview).toHaveBeenCalledWith('male')
  })

  it('moves selection with arrow keys', () => {
    setup()
    screen.getByRole('radio', { name: 'Masculina' }).focus()
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' })
    expect(screen.getByRole('radio', { name: 'Feminina' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Feminina' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Masculina' })).toHaveAttribute('aria-checked', 'true')
    expect(playVoicePreview).toHaveBeenCalledTimes(2)
  })

  it('offers "Modo fácil", off by default, and persists the choice', () => {
    useAppStore.setState({ easyReview: false })
    setup()
    const toggle = screen.getByRole('switch', { name: /Modo fácil/ })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveTextContent('Mostra opções de resposta nas revisões')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(localStorage.getItem('tango-easy-review')).toBe('on')
    expect(useAppStore.getState().easyReview).toBe(true)

    fireEvent.click(toggle)
    expect(localStorage.getItem('tango-easy-review')).toBe('off')
    expect(useAppStore.getState().easyReview).toBe(false)
  })

  it('puts the Revisões section before Aparência', () => {
    setup()
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.slice(0, 2)).toEqual(['Revisões', 'Aparência'])
  })

  it('shows the required credits', () => {
    setup()
    expect(screen.getByText('VOICEVOX:春日部つむぎ')).toBeInTheDocument()
    expect(screen.getByText('VOICEVOX:青山龍星')).toBeInTheDocument()
  })
})

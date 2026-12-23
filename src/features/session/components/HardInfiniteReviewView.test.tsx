import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('@/lib/supabase', async () => {
  const { createSupabaseMock } = await import('@/test/supabase-mock')
  return { supabase: createSupabaseMock({}) }
})
vi.mock('@/features/cards/utils/speak', () => ({ playKana: vi.fn(), playAnswerKana: vi.fn(), stopKana: vi.fn() }))
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>()
  return { ...actual, AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</> }
})

import { InfiniteReviewSessionView } from './InfiniteReviewSessionView'
import { TAP_GUARD_MS } from './HardReviewStage'
import { supabase } from '@/lib/supabase'
import { useAppStore } from '@/lib/store'
import type { Card } from '@/types'

const cards = [
  { id: 'c-a', character: 'あ', romaji: 'a' },
  { id: 'c-i', character: 'い', romaji: 'i' },
] as Card[]

const setup = () =>
  render(
    <MemoryRouter initialEntries={['/session']}>
      <Routes>
        <Route path="/session" element={<InfiniteReviewSessionView cards={cards} />} />
        <Route path="/home" element={<p>home screen</p>} />
      </Routes>
    </MemoryRouter>,
  )

const wait = () => act(async () => void (await vi.advanceTimersByTimeAsync(TAP_GUARD_MS)))
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
async function rate(name: 'Errei' | 'Acertei') {
  await wait()
  click('Mostrar resposta')
  await wait()
  click(name)
}

beforeEach(() => {
  vi.useFakeTimers()
  useAppStore.setState({ easyReview: false, reviewedToday: 0, learnedToday: 0 })
})
afterEach(() => vi.useRealTimers())

describe('hard Infinite Review', () => {
  it('scores, ends, restarts and never touches Supabase', async () => {
    setup()
    expect(screen.getByRole('img', { name: '0 acertos, 0 erros' })).toBeInTheDocument()
    await rate('Acertei')
    await rate('Errei')
    await rate('Acertei')
    expect(screen.getByRole('img', { name: '2 acertos, 1 erro' })).toBeInTheDocument()

    click('✕ Sair')
    expect(screen.getByRole('heading', { name: 'Prática encerrada' })).toBeInTheDocument()
    expect(screen.getByText('Foi só treino: seu agendamento não mudou')).toBeInTheDocument()
    expect(screen.getByTestId('final-score')).toHaveTextContent('✓ 2')
    expect(screen.getByTestId('final-score')).toHaveTextContent('✗ 1')
    expect(screen.getByText('67%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus()
  })

  it('"Praticar de novo" starts over with a clean score', async () => {
    setup()
    await rate('Errei')
    click('✕ Sair')
    click('Praticar de novo')
    expect(screen.getByRole('img', { name: '0 acertos, 0 erros' })).toBeInTheDocument()
    expect(screen.getByText('Qual é o som?')).toBeInTheDocument()

    expect(supabase.from).not.toHaveBeenCalled()
    expect(supabase.rpc).not.toHaveBeenCalled()
    expect(useAppStore.getState()).toMatchObject({ reviewedToday: 0, learnedToday: 0 })
  })

  it('leaves straight away when nothing was answered', () => {
    setup()
    click('✕ Sair')
    expect(screen.getByText('home screen')).toBeInTheDocument()
  })
})

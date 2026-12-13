import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { hasSeenSupportNotice, PIX_PAYLOAD, SEEN_KEY, SupportNoticeOnce } from './SupportNotice'

// jsdom não implementa <dialog>.showModal
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

describe('aviso de site em construção', () => {
  beforeEach(() => localStorage.clear())

  it('aparece na primeira visita e não volta depois de fechado', () => {
    const { unmount } = render(<SupportNoticeOnce />)
    expect(screen.getByText('Site em construção')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(localStorage.getItem(SEEN_KEY)).toBe('1')
    expect(hasSeenSupportNotice()).toBe(true)
    unmount()
    render(<SupportNoticeOnce />)
    expect(screen.queryByText('Site em construção')).not.toBeInTheDocument()
  })

  it('payload Pix com CRC válido e identificação MemoryMed', () => {
    let crc = 0xffff
    for (const ch of PIX_PAYLOAD.slice(0, -4)) {
      crc ^= ch.charCodeAt(0) << 8
      for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
    expect(crc.toString(16).toUpperCase().padStart(4, '0')).toBe(PIX_PAYLOAD.slice(-4))
    expect(PIX_PAYLOAD).toContain('MemoryMed - Aquele Cafezinho')
  })
})

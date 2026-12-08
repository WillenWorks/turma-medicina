import { describe, expect, it } from 'vitest'
import { checkUpload, formatBytes, MAX_UPLOAD_BYTES, MATERIAL_CATEGORY_ORDER, safeFileName, storagePathFor } from '@turma/shared'
import { quotaError, STORAGE_PATH_PATTERN, STORAGE_QUOTA_BYTES } from '../src/lib/storage-rules'

const MB = 1024 * 1024

describe('checkUpload', () => {
  it('aceita PDF, Word, PowerPoint, Excel, texto e imagens até 10 MB', () => {
    expect(checkUpload({ name: 'lista.pdf', size: 2 * MB, type: 'application/pdf' })).toBeNull()
    expect(checkUpload({ name: 'roteiro.docx', size: MB, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBeNull()
    expect(checkUpload({ name: 'foto.jpg', size: MB, type: 'image/jpeg' })).toBeNull()
    expect(checkUpload({ name: 'a.pdf', size: MAX_UPLOAD_BYTES, type: 'application/pdf' })).toBeNull()
  })

  it('arquivo grande manda para o Drive', () => {
    expect(checkUpload({ name: 'livro.pdf', size: 20 * MB, type: 'application/pdf' })).toMatch(/Drive/)
  })

  it('recusa tipos fora da lista e arquivo vazio', () => {
    expect(checkUpload({ name: 'virus.exe', size: MB, type: 'application/x-msdownload' })).toMatch(/Tipo de arquivo/)
    expect(checkUpload({ name: 'video.mp4', size: MB, type: 'video/mp4' })).toMatch(/Tipo de arquivo/)
    expect(checkUpload({ name: 'a.pdf', size: 0, type: 'application/pdf' })).toMatch(/vazio/)
  })

  it('aceita extensão conhecida quando o navegador não informa o tipo', () => {
    expect(checkUpload({ name: 'lista.PDF', size: MB, type: '' })).toBeNull()
    expect(checkUpload({ name: 'x.bin', size: MB, type: '' })).toMatch(/Tipo de arquivo/)
  })
})

describe('nome e caminho no bucket', () => {
  it('tira acentos, espaços e caracteres perigosos, mantendo a extensão', () => {
    expect(safeFileName('Lista de Exercícios 1 (Anatomia).PDF')).toBe('lista-de-exercicios-1-anatomia.pdf')
    expect(safeFileName('../../etc/passwd')).toBe('etc-passwd')
    expect(safeFileName('???.pdf')).toBe('arquivo.pdf')
  })

  it('limita o tamanho do nome', () => {
    expect(safeFileName(`${'a'.repeat(300)}.pdf`).length).toBeLessThanOrEqual(84)
  })

  it('caminho = pasta da disciplina (ou geral) + id + nome seguro', () => {
    expect(storagePathFor('d1', 'u1', 'Lista 1.pdf')).toBe('d1/u1-lista-1.pdf')
    expect(storagePathFor(null, 'u1', 'Lista 1.pdf')).toBe('geral/u1-lista-1.pdf')
  })
})

describe('caminho aceito na criação do material', () => {
  const d = '0f8fad5b-d9cb-469f-a165-70867728950e'
  const u = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
  it('aceita só caminhos no formato gerado pela API', () => {
    expect(STORAGE_PATH_PATTERN.test(storagePathFor(d, u, 'Lista 1.pdf'))).toBe(true)
    expect(STORAGE_PATH_PATTERN.test(storagePathFor(null, u, 'x.png'))).toBe(true)
    expect(STORAGE_PATH_PATTERN.test(`${d}/../outro/${u}-x.pdf`)).toBe(false)
    expect(STORAGE_PATH_PATTERN.test('qualquer/coisa.pdf')).toBe(false)
  })
})

describe('espaço total', () => {
  it('recusa quando passaria do teto', () => {
    expect(quotaError(STORAGE_QUOTA_BYTES - 5 * MB, 4 * MB)).toBeNull()
    expect(quotaError(STORAGE_QUOTA_BYTES - 5 * MB, 6 * MB)).toMatch(/espaço/)
  })
})

describe('apoio', () => {
  it('formata tamanhos em português', () => {
    expect(formatBytes(1_258_291)).toBe('1,2 MB')
    expect(formatBytes(900)).toBe('900 B')
    expect(formatBytes(15_360)).toBe('15 KB')
  })

  it('pastas do Drive vêm primeiro na página da disciplina', () => {
    expect(MATERIAL_CATEGORY_ORDER[0]).toBe('pastas')
  })
})

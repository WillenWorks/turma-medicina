import { describe, expect, it } from 'vitest'
import { parseMaterialUrl } from '../src/lib/material-url'

describe('parseMaterialUrl', () => {
  it.each([
    ['https://drive.google.com/file/d/1AbC_dEf-123/view?usp=sharing', 'drive_file', '1AbC_dEf-123'],
    ['https://drive.google.com/open?id=1XyZ987', 'drive_file', '1XyZ987'],
    ['https://docs.google.com/document/d/1DocId_9/edit', 'drive_file', '1DocId_9'],
    ['https://docs.google.com/presentation/d/1Slides/edit#slide=id.p', 'drive_file', '1Slides'],
    ['https://drive.google.com/drive/folders/1Folder-ABC', 'drive_folder', '1Folder-ABC'],
    ['https://drive.google.com/drive/u/1/folders/1Folder2?usp=drive_link', 'drive_folder', '1Folder2'],
  ])('reconhece %s', (url, kind, id) => {
    expect(parseMaterialUrl(url)).toEqual({ kind, driveFileId: id })
  })

  it('trata outros sites como link comum', () => {
    expect(parseMaterialUrl('https://www.youtube.com/watch?v=abc')).toEqual({ kind: 'link', driveFileId: null })
  })
})

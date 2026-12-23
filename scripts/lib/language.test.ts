import { describe, expect, it } from 'vitest'
import { MIN_LATIN_SHARE, isMostlyLatin, latinShare } from './language.ts'

describe('latinShare', () => {
  it('is 1 for English, accented Latin letters, and text without letters', () => {
    expect(latinShare('Create and edit slide decks.')).toBe(1)
    expect(latinShare('Résumé façade naïve')).toBe(1)
    expect(latinShare('')).toBe(1)
    expect(latinShare('1234 (55%) - 2026')).toBe(1)
  })

  it('is 0 for text in Chinese, Japanese, Korean, Russian, or Arabic', () => {
    for (const text of ['飞书云文档内容操作：读取、创建、编辑文档', 'スライドを作成して編集する', '문서를 만들고 편집합니다', 'Создание и редактирование документов', 'إنشاء المستندات وتحريرها']) {
      expect(latinShare(text)).toBe(0)
    }
  })

  it('counts the Latin letters of a mixed description', () => {
    expect(latinShare('abcd飞')).toBeCloseTo(0.8)
  })
})

describe('isMostlyLatin', () => {
  it('rejects a Chinese description that names English products', () => {
    const description = '飞书云空间（云盘/云存储）：管理 Drive 文件和文件夹，包含上传/下载、创建文件夹、复制/移动/删除、查看元数据和本地文件导入。用户需要整理云盘目录时使用'
    expect(latinShare(description)).toBeLessThan(MIN_LATIN_SHARE)
    expect(isMostlyLatin(description)).toBe(false)
  })

  it('keeps an English description that lists a few Chinese trigger words', () => {
    const description = 'Use when someone asks how to earn more from their own experience: side income, monetizing a skill, 副业, 变现, 外快, or pastes a résumé asking what they could do with it.'
    expect(isMostlyLatin(description)).toBe(true)
  })
})

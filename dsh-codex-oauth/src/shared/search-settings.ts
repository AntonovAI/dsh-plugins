import { isIP } from 'node:net'
import { domainToASCII } from 'node:url'

export type SearchMode = 'cached' | 'indexed' | 'live'

export interface SearchSettings {
  mode: SearchMode
  allowed_domains: string
  blocked_domains: string
}

const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function parseDomainLines(text: string): string[] {
  const domains = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (/[\s:/\\?#@%*]/u.test(line)) throw new Error('Укажите домен без протокола, порта или пути')
    const domain = domainToASCII(line).toLowerCase().replace(/\.$/, '')
    const labels = domain.split('.')
    if (domain.length > 253 || labels.length < 2 || !labels.every(label => dnsLabel.test(label)) || isIP(domain)) {
      throw new Error('Укажите корректный домен')
    }
    domains.add(domain)
    if (domains.size > 100) throw new Error('Допускается до 100 доменов в каждом списке')
  }
  return [...domains]
}

export function parseSearchCountry(value: string): string {
  const country = value.trim().toUpperCase()
  if (country && !/^[A-Z]{2}$/.test(country)) throw new Error('Код страны должен состоять из двух букв')
  return country
}

/** Envia o arquivo direto para o link assinado (PUT), com progresso. Usado em Materiais e nos anexos do mural. */
export function uploadFile(url: string, headers: Record<string, string>, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('O envio do arquivo falhou. Tente de novo.')))
    xhr.onerror = () => reject(new Error('Sem conexão durante o envio. Tente de novo.'))
    xhr.send(file)
  })
}

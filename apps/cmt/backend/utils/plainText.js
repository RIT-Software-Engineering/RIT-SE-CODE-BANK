export function toPlainText(html){
    return String(html ?? '')
        .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
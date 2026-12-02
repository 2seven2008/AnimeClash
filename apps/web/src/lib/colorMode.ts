/** Modo claro/escuro: classe `dark` no <html>, salva no navegador. Sem escolha salva, segue o sistema. */
const KEY = 'color-mode';

/** Roda no <head> antes de desenhar, para não piscar o tema errado. */
export const colorModeScript = `try{var m=localStorage.getItem('${KEY}');if(m==='dark'||(!m&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export const isDark = () => document.documentElement.classList.contains('dark');
export function setDark(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(KEY, dark ? 'dark' : 'light');
}

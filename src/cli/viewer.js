import '../web/style.css'
import 'katex/dist/katex.min.css'
import { mount } from '../web/index.js'

const { source, theme } = JSON.parse(document.querySelector('#program').textContent)
document.documentElement.style.colorScheme = theme
const main = document.querySelector('main')
mount(main, {
  source,
  theme,
  onError(error) { main.dataset.error = error.message },
})
main.dataset.ready = 'true'

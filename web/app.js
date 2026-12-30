const $ = selector => document.querySelector(selector)
const fields = ['oneW', 'oneM', 'threeM', 'sixM', 'oneY']
const pct = n => (n >= 0 ? '+' : '') + n.toFixed(1) + '%'
const make = (tag, value = '', className = '') => {
  const el = document.createElement(tag)
  el.textContent = value
  el.className = className
  return el
}
let lane = 'all', sort = 'score', direction = -1, choice = data.rows[0], days = 63
let horizon = 'oneW'
function visible() {
  const value = r => r.performance[sort] ?? r[sort]
  return data.rows.filter(r => lane === 'all' || r.lane === lane).sort((a,b) => {
    const diff = sort === 'name' ? a.name.localeCompare(b.name) : value(a) - value(b)
    return direction * diff
  })
}
function bars(parent, labels, row) {
  parent.replaceChildren()
  for (const [key, title] of labels) {
    const item = make('div', '', 'factor')
    const track = make('div')
    const fill = make('i')
    fill.style.width = row[key] + '%'
    track.append(fill)
    item.append(make('span', title), track, make('b', row[key]))
    parent.append(item)
  }
}
function chart() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 440 213')
  svg.setAttribute('role','img')
  const series = [choice.series, data.broad, data.growth].map(values => {
    const window = values.slice(-days-1)
    return window.map(v => (v / window[0] - 1) * 100)
  })
  const fmt = value => value.toFixed(2)
  const end = series[0].at(-1)
  $('#gain').textContent = pct(end)
  $('#gain').classList.toggle('negative', end < 0)
  svg.setAttribute('aria-label',choice.name + ' returned ' + pct(end) +
    ' over ' + days + ' sessions. Broad ' + pct(series[1].at(-1)) + ', growth ' + pct(series[2].at(-1)))
  const low = Math.floor(Math.min(...series.flat()) - .3)
  const high = Math.ceil(Math.max(...series.flat()) + .3)
  const x = i => i / days * 373 + 3
  const y = n => 177 - (n - low) * 166 / (high - low)
  function draw(tag, attrs, label = '') {
    const node = document.createElementNS(svg.namespaceURI, tag)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    node.textContent = label
    svg.append(node)
  }
  const font = { fill: '#adbed6', 'font-size': 13, 'font-family': 'Arial' }
  for (let i=0; i<=4; i++) {
    const n = low + (high-low) * i / 4
    draw('line',{x1:3,x2:378,y1:y(n),y2:y(n),stroke:'#2a3d51','stroke-dasharray':'3 4'})
    draw('text',{...font,x:438,y:y(n)+4,'text-anchor':'end'},n.toFixed(1) + '%')
  }
  for (let part=0; part<=3; part++) {
    const index = Math.round(part * days / 3)
    const date = new Date(data.dates.at(-days-1+index) + 'T12:00:00Z')
    const label = date.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
    draw('text',{...font,x:x(index),y:203,'text-anchor':part===0?'start':part===3?'end':'middle'},label)
  }
  for (const i of [1,2,0]) {
    const values = series[i]
    const color = ['#56e1c2','#849fff','#f4ba79'][i]
    const d = values.map((v,j) => (j?'L':'M')+fmt(x(j))+' '+fmt(y(v))).join(' ')
    if (!i) draw('path',{d:d+' L376 177 L3 177Z',fill:color,opacity:0.07})
    draw('path',{d,stroke:color,'stroke-width':i===0?2.6:1.75,fill:'none','stroke-linejoin':'round'})
    draw('circle',{cx:376,cy:y(values.at(-1)),r:i===0?4:2.5,fill:color})
  }
  $('#chart').replaceChildren(svg)
  document.querySelectorAll('[data-days]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.days === days)))
}
function render() {
  const rows = visible()
  if (!rows.includes(choice)) choice = rows[0]
  $('#count').textContent = rows.length + ' of ' + data.rows.length + ' themes'
  $('#filters').replaceChildren()
  for (const option of ['all','established','emerging','watch']) {
    const count = data.rows.filter(r => option==='all' || r.lane===option).length
    const button = make('button',option==='all'?'All themes':option[0].toUpperCase()+option.slice(1))
    button.dataset.lane = option
    button.setAttribute('aria-pressed',String(lane === option))
    button.disabled = count === 0
    button.append(make('b',count))
    button.onclick = () => {
      lane = option
      render()
      $('#filters [aria-pressed=true]').focus({ preventScroll:true })
    }
    $('#filters').append(button)
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    const active = button.dataset.sort === sort
    button.parentElement.classList.toggle('extra', fields.includes(button.dataset.sort) && button.dataset.sort !== horizon)
    button.parentElement.setAttribute('aria-sort',active ? direction === 1 ? 'ascending' : 'descending' : 'none')
  }
  for (const button of document.querySelectorAll('[data-horizon]')) {
    button.setAttribute('aria-pressed',String(button.dataset.horizon === horizon))
  }
  $('tbody').replaceChildren()
  for (const row of rows) {
    const tr = make('tr','','theme' + (choice === row?' active':''))
    const first = make('td')
    const button = make('button',row.name,row.lane)
    button.setAttribute('aria-label',row.name + ', ' + row.lane)
    button.setAttribute('aria-pressed',String(choice===row))
    first.append(button)
    tr.append(first, make('td',row.score))
    tr.onclick = () => {
      choice = row
      render()
      $('tr.active button').focus({preventScroll:true})
      if (matchMedia('(max-width:990px)').matches) $('#detail').scrollIntoView({block:'start'})
    }
    for (const [i,key] of fields.entries()) {
      const value = row.performance[key]
      const td = make('td', pct(value), 'move' + (value < 0?' loss':''))
      td.classList.toggle('extra', key !== horizon)
      td.style.setProperty('--intensity', Math.min(.38,.065+.32*Math.abs(value)/[3,9,18,27,45][i]))
      tr.append(td)
    }
    $('tbody').append(tr)
  }
  $('#name').textContent = choice.name
  $('#category').textContent = choice.category
  $('#lane').textContent = choice.lane
  $('#lane').className = choice.lane
  $('#why').textContent = choice.reason
  $('#trend').textContent = choice.stageLabel
  bars($('#factors'),[['structureScore','Structure'],['performanceScore','Performance'],
    ['improvementScore','Improvement'],['accelerationScore','Acceleration'],['locationScore','Location']],choice)
  chart()
}
for (const button of document.querySelectorAll('[data-sort]')) {
  button.onclick = () => {
    const key = button.dataset.sort
    direction = key === sort ? -direction : key === 'name' ? 1 : -1
    sort = key
    if (fields.includes(key)) horizon = key
    render()
  }
}
for (const button of document.querySelectorAll('[data-horizon]')) {
  button.onclick = () => {
    horizon = button.dataset.horizon
    if (fields.includes(sort)) sort = horizon
    render()
  }
}
for (const button of document.querySelectorAll('[data-days]')) {
  button.onclick = () => { days = Number(button.dataset.days); chart() }
}
$('#export').onclick = () => {
  const lines = ['theme,lane,score,week_pct,month_pct,quarter_pct,half_year_pct,year_pct']
  for (const r of visible()) {
    lines.push([r.name,r.lane,r.score,...fields.map(key => r.performance[key].toFixed(4))].join(','))
  }
  const anchor = make('a')
  anchor.href = URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}))
  anchor.download = 'synthetic-themes.csv'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href),1000)
}
$('#dates').textContent = 'Snapshot  /  ' + data.asOf + '  ·  320 sessions'
render()

import { useEffect, useRef, useState, type FormEvent } from 'react'

type Audience = 'responsable' | 'veterinario'
type Message = { id: number; role: 'assistant' | 'user'; text: string }

const species = ['Perro', 'Gato', 'Caballo', 'Bovino', 'Ave', 'Conejo', 'Reptil', 'Pequeño mamífero', 'Fauna silvestre', 'Otro']

const starters: Record<Audience, string> = {
  responsable: 'Hola. Puedo ayudarte a organizar preguntas generales para la consulta veterinaria. ¿Qué te gustaría saber?',
  veterinario: 'Asistente en modo de prueba. Puedo ayudarte a ordenar una lista de revisión general; las decisiones clínicas deben validarse con fuentes veterinarias actuales y tu criterio profesional.',
}

const suggestions: Record<Audience, string[]> = {
  responsable: ['¿Qué señales pueden ser una urgencia?', '¿Qué información llevo a la consulta?', '¿Cómo preparo una visita preventiva?'],
  veterinario: ['Ayúdame a organizar un triaje inicial', '¿Qué datos conviene revisar antes de una pauta?', 'Dame una estructura para la nota clínica'],
}

const normalize = (text: string) => text.toLocaleLowerCase('es-CR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function demoAnswer(question: string, audience: Audience, animal: string) {
  const text = normalize(question)
  const emergency = /urgenc|emergenc|respir|convulsion|convuls|sangrad|hemorrag|desmay|colaps|veneno|toxic|intoxic|no puede orinar|no orina|golpe fuerte|atropell|mordedura/.test(text)
  const medication = /dosis|medicament|antibiot|analges|pastilla|tableta|mg\b|farmac|recetar|prescri/.test(text)
  const vaccine = /vacun|refuerzo|desparasit/.test(text)

  if (emergency) {
    return audience === 'responsable'
      ? `Si ${animal.toLocaleLowerCase('es-CR')} presenta dificultad para respirar, convulsiones, sangrado abundante, colapso, dolor intenso o pudo ingerir una sustancia tóxica, contacta ahora a una clínica veterinaria y organiza el traslado. No esperes a que este chat responda ni administres medicamentos o provoques el vómito sin indicación profesional. Esta es una simulación y no puede valorar al animal.`
      : `Para ${animal.toLocaleLowerCase('es-CR')}, trata los signos que mencionas como motivo de evaluación veterinaria urgente. Prioriza el triaje y la estabilización según el protocolo de tu clínica; documenta cronología, exposición, parámetros y tratamientos previos. Esta respuesta demo no sustituye protocolos de emergencia ni una valoración clínica.`
  }

  if (medication) {
    return audience === 'responsable'
      ? 'No puedo indicar medicamentos ni dosis. El fármaco y la cantidad dependen de la especie, peso, edad, estado de salud y otros factores; algunos productos de uso humano pueden ser peligrosos para animales. Consulta con un veterinario antes de dar cualquier medicamento.'
      : 'No generaré una prescripción ni una dosis. Antes de definir un plan, verifica especie, peso medido, edad, indicación, comorbilidades, función orgánica, interacciones, formulación y requisitos locales (incluidos tiempos de retiro cuando apliquen). Confirma la elección con una fuente farmacológica veterinaria vigente y el criterio del profesional responsable.'
  }

  if (vaccine) {
    return audience === 'responsable'
      ? `El plan preventivo para ${animal.toLocaleLowerCase('es-CR')} se decide según especie, edad, antecedentes, salud, estilo de vida y riesgos locales. Lleva el carné o fechas conocidas a la clínica; el veterinario confirmará qué corresponde y cuándo.`
      : `Para orientar un plan preventivo de ${animal.toLocaleLowerCase('es-CR')}, revisa especie, edad, estado sanitario, historial verificable, exposición, productos autorizados y lineamientos locales vigentes. Confirma indicaciones y contraindicaciones en la ficha técnica y protocolo de la clínica.`
  }

  if (audience === 'responsable') {
    return `Para orientarte sobre ${animal.toLocaleLowerCase('es-CR')}, anota cuándo empezó, qué cambios observas, alimentación y agua, medicamentos o posibles exposiciones, y cualquier antecedente relevante. Si empeora o aparece dificultad respiratoria, convulsiones, sangrado abundante, colapso o dolor intenso, contacta una clínica de inmediato. Para recomendar próximos pasos hace falta una evaluación veterinaria.`
  }

  return `Como guía de organización para ${animal.toLocaleLowerCase('es-CR')}, puedes estructurar la revisión en: motivo y cronología; antecedentes y exposiciones; especie, edad y peso medido; hallazgos del examen; lista de problemas y diferenciales; pruebas consideradas; plan aprobado y seguimiento. Adapta cada punto a la especie y al caso, y valida decisiones con referencias clínicas actuales.`
}

export default function AssistantChat() {
  const [audience, setAudience] = useState<Audience>('responsable')
  const [animal, setAnimal] = useState('Perro')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([{ id: 1, role: 'assistant', text: starters.responsable }])
  const timer = useRef<number | undefined>(undefined)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  useEffect(() => () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current)
  }, [])

  const changeAudience = (next: Audience) => {
    if (next === audience) return
    if (timer.current !== undefined) window.clearTimeout(timer.current)
    setAudience(next)
    setBusy(false)
    setMessages([{ id: Date.now(), role: 'assistant', text: starters[next] }])
  }

  const clearChat = () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current)
    setBusy(false)
    setDraft('')
    setMessages([{ id: Date.now(), role: 'assistant', text: starters[audience] }])
  }

  const send = (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    const now = Date.now()
    setMessages((current) => [...current, { id: now, role: 'user', text: question }])
    setDraft('')
    setBusy(true)
    timer.current = window.setTimeout(() => {
      setMessages((current) => [...current, { id: now + 1, role: 'assistant', text: demoAnswer(question, audience, animal) }])
      setBusy(false)
      timer.current = undefined
    }, 450)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    send(draft)
  }

  return <section className="chat-layout" aria-label="Asistente veterinario">
    <div className="panel chat-panel">
      <div className="chat-topline">
        <div className="chat-title"><span className="chat-brand-mark">✦</span><div><span className="eyebrow">ASISTENTE OPEN VET</span><h2>Orientación veterinaria</h2><p>Prueba una conversación según tu perfil y especie.</p></div></div>
        <span className="demo-ai-chip">MODO DEMO</span>
      </div>

      <div className="chat-controls">
        <div className="chat-audience" role="group" aria-label="Perfil de conversación">
          <button className={audience === 'responsable' ? 'chat-toggle-active' : ''} onClick={() => changeAudience('responsable')} type="button">Responsable</button>
          <button className={audience === 'veterinario' ? 'chat-toggle-active' : ''} onClick={() => changeAudience('veterinario')} type="button">Médico veterinario</button>
        </div>
        <label className="chat-species">Especie
          <select value={animal} onChange={(event) => setAnimal(event.target.value)} aria-label="Especie del animal">
            {species.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <button className="chat-clear" onClick={clearChat} type="button">Nueva conversación</button>
      </div>

      <div className="chat-safety"><span>ⓘ</span><p><strong>Solo simulación local; no se consulta OpenAI.</strong> No incluyas nombres, teléfonos, identificaciones ni otros datos privados. No diagnostica ni prescribe. Ante una urgencia, contacta directamente a una clínica veterinaria.</p></div>

      <div className="chat-transcript" role="log" aria-live="polite" aria-relevant="additions text">
        {messages.map((message) => <div className={`chat-message-row ${message.role === 'user' ? 'chat-message-user' : ''}`} key={message.id}>
          {message.role === 'assistant' && <span className="chat-message-mark">✦</span>}
          <div className={`chat-bubble ${message.role === 'user' ? 'chat-bubble-user' : ''}`}><span className="chat-sender">{message.role === 'user' ? 'Tú' : audience === 'responsable' ? 'Asistente para responsables' : 'Asistente para profesionales'}</span><p>{message.text}</p></div>
        </div>)}
        {busy && <div className="chat-message-row"><span className="chat-message-mark">✦</span><div className="chat-bubble"><span className="chat-sender">Open Vet · prueba</span><p className="chat-typing">Preparando respuesta…</p></div></div>}
        <div ref={endRef} />
      </div>

      {!busy && <div className="chat-suggestions"><span>Prueba con una pregunta</span>{suggestions[audience].map((suggestion) => <button key={suggestion} onClick={() => send(suggestion)} type="button">{suggestion}</button>)}</div>}
      <form className="chat-composer" onSubmit={submit}>
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={audience === 'responsable' ? 'Escribe una pregunta general…' : 'Escribe una consulta de orientación…'} aria-label="Escribe tu pregunta" rows={2} disabled={busy} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(draft) } }} />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Enviar pregunta">Enviar <span>↑</span></button>
      </form>
      <p className="chat-footnote">Las respuestas son guiones de ejemplo, no consejo médico ni una respuesta generada por inteligencia artificial.</p>
    </div>
    <aside className="panel chat-side-panel">
      <span className="chat-side-icon">🐾</span><span className="eyebrow">PARA UNA MEJOR ORIENTACIÓN</span>
      <h3>Contexto útil, sin datos personales</h3>
      <p>En una futura versión conectada, el asistente podrá responder con mayor contexto. Por ahora, usa solo preguntas generales y evita incluir información que identifique a una persona o a un paciente.</p>
      <div className="chat-side-divider" />
      <strong>Si parece una urgencia</strong>
      <p>Dificultad para respirar, convulsiones, sangrado abundante, colapso o posible intoxicación ameritan contactar a un veterinario de inmediato.</p>
      <a href="https://www.msdvetmanual.com/es/veterinary/multimedia/table/cu%C3%A1ndo-acudir-a-un-veterinario" target="_blank" rel="noreferrer">Ver guía general de urgencias <span>↗</span></a>
    </aside>
  </section>
}

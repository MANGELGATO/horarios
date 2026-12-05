import './ModalidadSwitch.css'

export default function ModalidadSwitch({
  planModalidad,
  onChangePlan,
  totalNormal = 0,
  totalMixto = 0,
  esAdmin = false,
  onIrAdminHorarios,
}) {
  const esMixta = planModalidad === 'mixta'

  return (
    <div className={`modalidad-bar ${esMixta ? 'modalidad-bar--mixta' : ''}`}>
      <div className="modalidad-bar__info">
        <span className="modalidad-bar__eyebrow">Plan de estudios activo</span>
        <div className="modalidad-bar__title-row">
          <strong className="modalidad-bar__title">
            {esMixta ? 'Modalidad Mixta' : 'Plan Normal'}
          </strong>
          <span className="modalidad-bar__count">
            {esMixta
              ? `${totalMixto} clase${totalMixto !== 1 ? 's' : ''} en vaciado mixto`
              : `${totalNormal} clase${totalNormal !== 1 ? 's' : ''} en vaciado general`}
          </span>
        </div>
      </div>

      <div className="modalidad-bar__controls">
        <div className="modalidad-segmented" role="group" aria-label="Selector de plan de estudios">
          <button
            type="button"
            className={`modalidad-segmented__btn ${!esMixta ? 'modalidad-segmented__btn--active' : ''}`}
            onClick={() => onChangePlan('normal')}
          >
            Plan Normal
          </button>
          <button
            type="button"
            className={`modalidad-segmented__btn ${esMixta ? 'modalidad-segmented__btn--active modalidad-segmented__btn--mixta' : ''}`}
            onClick={() => onChangePlan('mixta')}
          >
            Modalidad Mixta
          </button>
        </div>

        {esMixta && totalMixto === 0 && esAdmin && onIrAdminHorarios && (
          <button
            type="button"
            className="modalidad-bar__import-btn"
            onClick={onIrAdminHorarios}
          >
            + Cargar vaciado mixto
          </button>
        )}
      </div>
    </div>
  )
}

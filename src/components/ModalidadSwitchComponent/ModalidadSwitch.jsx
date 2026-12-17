import './ModalidadSwitch.css'

export default function ModalidadSwitch({
  planModalidad,
  onChangePlan,
  bloqueMixto = 1,
  onChangeBloqueMixto,
  totalNormal = 0,
  totalMixto = 0,
  totalMixtoB1 = 0,
  totalMixtoB2 = 0,
  esAdmin = false,
  onIrAdminHorarios,
}) {
  const esMixta = planModalidad === 'mixta'
  const countBloqueActivo = bloqueMixto === 2 ? totalMixtoB2 : totalMixtoB1

  return (
    <div className={`modalidad-bar ${esMixta ? 'modalidad-bar--mixta' : ''}`}>
      <div className="modalidad-bar__info">
        <span className="modalidad-bar__eyebrow">Plan de estudios activo</span>
        <div className="modalidad-bar__title-row">
          <strong className="modalidad-bar__title">
            {esMixta ? `Modalidad Mixta · Bloque ${bloqueMixto}` : 'Plan Normal'}
          </strong>
          <span className="modalidad-bar__count">
            {esMixta
              ? `${countBloqueActivo || totalMixto} clase${(countBloqueActivo || totalMixto) !== 1 ? 's' : ''} en Bloque ${bloqueMixto}`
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

        {esMixta && onChangeBloqueMixto && (
          <div className="modalidad-segmented modalidad-segmented--bloque" role="group" aria-label="Selector de bloque de Modalidad Mixta">
            <button
              type="button"
              className={`modalidad-segmented__btn ${bloqueMixto === 1 ? 'modalidad-segmented__btn--active modalidad-segmented__btn--mixta' : ''}`}
              onClick={() => onChangeBloqueMixto(1)}
            >
              Bloque 1{totalMixtoB1 > 0 ? ` (${totalMixtoB1})` : ''}
            </button>
            <button
              type="button"
              className={`modalidad-segmented__btn ${bloqueMixto === 2 ? 'modalidad-segmented__btn--active modalidad-segmented__btn--mixta' : ''}`}
              onClick={() => onChangeBloqueMixto(2)}
            >
              Bloque 2{totalMixtoB2 > 0 ? ` (${totalMixtoB2})` : ''}
            </button>
          </div>
        )}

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

import {memo} from 'react'
import type {Character, Language} from '@contracts'
import {cardPaintings, holoPaintings} from '@ui/card-paintings'
import SpellbookSurface from './SpellbookSurface'
import CardSilverGlint from './CardSilverGlint'
import CardTilt from './CardTilt'
import CatCardPainting from './CatCardPainting'

export type CardCat = Pick<Character, 'id' | 'portrait' | 'name'>

interface CardProps {
  cat: CardCat
  language: Language
  finish: 'graphite' | 'pearl'
  back: boolean
}

function CatCardFaces({cat, language, finish, back}: CardProps) {
  const painting = cardPaintings[cat.id]
  const layers = holoPaintings[cat.id]
  return (
    <CardTilt>
      <span className="card-turn">
        <span className={painting ? 'card-front has-painting' : 'card-front'}>
          {painting ? (
            <CatCardPainting src={painting} name={cat.name[language]} layers={layers} back={back} />
          ) : (
            <>
              <span className="portrait">{cat.portrait && <img src={cat.portrait} alt="" draggable={false} />}</span>
              <span className="card-name">{cat.name[language]}</span>
            </>
          )}
          {!layers && <CardSilverGlint finish="front" />}
        </span>
        <span className="card-back" aria-hidden="true">
          <SpellbookSurface surface={finish} />
          {finish === 'pearl' && <CardSilverGlint finish="pearl" />}
        </span>
      </span>
    </CardTilt>
  )
}

export default memo(CatCardFaces)

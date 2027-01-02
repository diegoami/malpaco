import type {MapCamera} from './mapCamera';
import type {GameMap,GameState} from '../core';
import type {MatchIdentity} from '../core/match-save';
import type {MapHandlers,MapViewState} from './mapView';
import type {BattleSpeed} from './battleController';
import type {GameOutcome} from './scoreboard';

/** The renderer and replay origin travel with the explicit save identity. */
export interface MatchPresentation {
 readonly identity:MatchIdentity;
 readonly label:string;
 readonly initialState:GameState;
 /** The host's file UI continues version-1 saves too (A13): the main game screen only. */
 readonly acceptsVersion1?:boolean;
 /** Observe a settled demo result while playback is running. */
 readonly demoAdvance?:(ready:boolean)=>void;
 /**
  * T96: the player's game (instant start): no file controls, New game confirms giving up, and
  * every new action is kept with `persist` so a refresh resumes; null clears it at the end.
  */
 readonly player?:{readonly freshStart?:boolean;
  /** T208: the player just tapped Start, New game or Resume saved game: that tap settles any older pause. */
  readonly startedByPlayer?:boolean;readonly persist?:(text:string|null)=>void;
  /** T100: the game opens paused when it was left paused; Pause and speed changes are remembered. */
  readonly paused?:boolean;readonly eventAck?:number;readonly eventMarksCleared?:number;readonly remember?:(change:{paused?:boolean;speed?:BattleSpeed;eventAck?:number;eventMarksCleared?:number})=>void;
  /** T100: a player game's end, recorded once on the scoreboard; `totals` is its result-card line. */
  readonly record?:(game:{result:GameOutcome;rounds:number;countries:number;seed:number;rules?:{readonly id:string;readonly version:number}})=>void;readonly totals?:()=>string};
 readonly createMap:(map:GameMap,handlers:MapHandlers)=>{readonly el:SVGSVGElement;readonly camera?:MapCamera;render(view:MapViewState):void};
}

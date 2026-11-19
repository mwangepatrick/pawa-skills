#!/usr/bin/env node
// Render a pawa-explain JSON file into one self-contained HTML page (light and dark themes).
// Usage: node pawa-explain.mjs <explain.json> [-o out.html]
// Zero dependencies. Prints the output path, or a list of errors and exits 1.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename, extname, join } from 'node:path';

const TYPES = [ 'anatomy', 'causes', 'states', 'conditions', 'matrix', 'fixes', 'evidence', 'callout' ];
const VERDICTS = [ 'ruled-out', 'confirmed', 'open' ];
const ROW_STATES = [ '', 'new', 'gone', 'stale', 'meta' ];
const TONES = [ 'good', 'bad', 'muted', '' ];

// ---------- Helpers. ----------

const esc = ( s ) => String( s ?? '' ).replace( /[&<>"']/g, ( c ) => ( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ] ) );

// `code`, **bold** and *italic*, after escaping.
const md = ( s ) => esc( s )
	.replace( /`([^`]+)`/g, '<code>$1</code>' )
	.replace( /\*\*([^*]+)\*\*/g, '<b>$1</b>' )
	.replace( /\*([^*\s][^*]*)\*/g, '<i>$1</i>' );

const opt = ( s, tag = 'p', cls = '' ) => ( s ? `<${ tag }${ cls ? ` class="${ cls }"` : '' }>${ md( s ) }</${ tag }>` : '' );

// ---------- Views. ----------

function chipList( items ) {
	return `<div class="chips">${ ( items || [] ).map( ( it ) => {
		const o = typeof it === 'string' ? { text: it } : it;
		const cls = o.kind === 'extra' ? 'chip ghost' : o.kind === 'free' ? 'chip free' : 'chip';
		return `<span class="${ cls }">${ md( o.text ) }</span>`;
	} ).join( '' ) }</div>`;
}

function renderAnatomy( v ) {
	const steps = ( v.steps || [] ).map( ( s, i ) => `<div><span class="n">step ${ i + 1 }</span><b>${ md( s.title ) }</b>${ md( s.text ) }</div>` ).join( '' );
	const side = ( o, cls ) => o ? `<div class="chipbox ${ cls }"><span class="label">${ md( o.label ) }</span>${ chipList( o.items ) }${ o.note ? `<span class="note">${ md( o.note ) }</span>` : '' }</div>` : '';
	const cmp = v.expected || v.actual ? `<div class="chips-compare">${ side( v.expected, 'ok' ) }${ side( v.actual, 'bad' ) }</div>` : '';
	return `${ steps ? `<div class="steps" style="--n:${ Math.min( v.steps.length, 4 ) }">${ steps }</div>` : '' }${ cmp }`;
}

function renderCauses( v ) {
	const pill = { 'ruled-out': [ 'no', 'Ruled out' ], confirmed: [ 'yes', 'Confirmed' ], open: [ 'open', 'Not checked' ] };
	const br = ( v.branches || [] ).map( ( b ) => {
		const [ cls, label ] = pill[ b.verdict ];
		return `<div class="branch ${ cls }"><span class="pill ${ cls }">${ label }</span><h3>${ md( b.text ) }</h3>${ opt( b.why, 'span', 'why' ) }</div>`;
	} ).join( '' );
	return `<div class="tree"><div class="root">${ md( v.question ) }</div><div class="branches">${ br }</div></div>`;
}

function renderStates( v ) {
	const frames = ( v.frames || [] ).map( ( f, i ) => {
		const tables = ( f.tables || [] ).map( ( t ) => `<div class="dbt"><div class="tn">${ md( t.name ) }</div><div class="rows">${
			( t.rows || [] ).map( ( r ) => {
				const cells = Array.isArray( r ) ? r : r.cells;
				const st = Array.isArray( r ) ? '' : ( r.state || '' );
				return `<div class="r ${ st }">${ cells.map( ( c ) => `<span>${ md( c ) }</span>` ).join( '' ) }</div>`;
			} ).join( '' ) || '<div class="r meta"><span>empty</span></div>'
		}</div></div>` ).join( '' );
		const counter = f.counter ? `<span class="counter${ f.counter.reset ? ' reset' : '' }">${ md( f.counter.label ) } <span>${ md( f.counter.value ) }</span></span>` : '';
		return `<div class="frame${ f.hot ? ' hot' : '' }"><div class="rail"><div class="dot">${ String.fromCharCode( 65 + i ) }</div><div class="wire"></div></div><div class="body">${
			opt( f.who, 'span', 'who' ) }<h3>${ md( f.title ) }</h3>${ tables ? `<div class="tables" style="--n:${ Math.min( f.tables.length, 3 ) }">${ tables }</div>` : '' }${ counter }${ opt( f.text, 'p', 'note' ) }</div></div>`;
	} ).join( '' );
	return `<div class="timeline">${ frames }</div>`;
}

function renderConditions( v ) {
	const n = ( v.conditions || [] ).length;
	const ins = ( v.conditions || [] ).map( ( c, i ) => {
		const cuts = ( c.cuts || [] ).map( ( k ) => `<div class="ft-cut yes"><b>${ md( k.fix ) }</b>${ md( k.text ) }</div>` ).join( '' );
		const open = c.open ? `<div class="ft-cut no">${ md( c.open ) }</div>` : '';
		return `<div class="ft-in"><div class="ft-node"><b>${ i + 1 } · ${ md( c.title ) }</b>${ opt( c.text, 'span' ) }${ opt( c.source, 'span', 'src' ) }</div>${ cuts }${ open }</div>`;
	} ).join( '' );
	return `<div class="scroll"><div class="ft" style="--n:${ n }"><div class="ft-top">${ md( v.result ) }</div><div class="ft-stem"></div><div class="ft-gate">${ v.gate === 'or' ? 'OR' : 'AND' }</div><div class="ft-stem"></div><div class="ft-bar"></div><div class="ft-inputs">${ ins }</div></div></div>${ opt( v.insight, 'p', 'insight' ) }`;
}

function renderMatrix( v ) {
	const head = `<tr><th>${ md( v.rowHeader || '' ) }</th>${ ( v.columns || [] ).map( ( c ) => `<th class="c">${ md( c ) }</th>` ).join( '' ) }</tr>`;
	const rows = ( v.rows || [] ).map( ( r ) => `<tr${ r.highlight ? ' class="here"' : '' }><td>${ md( r.label ) }${ r.sub ? `<br><span class="how">${ md( r.sub ) }</span>` : '' }</td>${
		( r.cells || [] ).map( ( c ) => {
			const o = typeof c === 'string' ? { text: c } : c;
			return `<td class="c"><span class="mk ${ o.tone || 'muted' }">${ md( o.text ) }</span></td>`;
		} ).join( '' ) }</tr>` ).join( '' );
	return `<div class="scroll"><table class="matrix"><thead>${ head }</thead><tbody>${ rows }</tbody></table></div>`;
}

function renderFixes( v ) {
	const rows = ( v.options || [] ).map( ( o ) => `<tr${ o.recommended ? ' class="rec"' : '' }><td><b>${ md( o.name ) }</b>${ o.recommended ? '<br><span class="note">recommended</span>' : '' }</td><td>${ md( o.change ) }</td><td class="num">${ md( o.time ) }</td><td>${ md( o.fixes ) }</td></tr>` ).join( '' );
	return `<div class="scroll"><table><thead><tr><th>Option</th><th>Change</th><th>Time</th><th>What it fixes</th></tr></thead><tbody>${ rows }</tbody></table></div>`;
}

const renderEvidence = ( v ) => `<ul class="evidence">${ ( v.items || [] ).map( ( i ) => `<li>${ md( i ) }</li>` ).join( '' ) }</ul>`;

const renderCallout = ( v ) => `<div class="belief"><ul>${ ( v.items || [] ).map( ( i ) => `<li>${ md( i ) }</li>` ).join( '' ) }</ul></div>`;

const RENDER = { anatomy: renderAnatomy, causes: renderCauses, states: renderStates, conditions: renderConditions, matrix: renderMatrix, fixes: renderFixes, evidence: renderEvidence, callout: renderCallout };

// ---------- Validation. ----------

function validate( p ) {
	const e = [];
	const need = ( o, k, where ) => { if ( o?.[ k ] === undefined || o[ k ] === '' ) e.push( `${ where }: missing "${ k }"` ); };
	const arr = ( o, k, where ) => { if ( ! Array.isArray( o?.[ k ] ) || ! o[ k ].length ) e.push( `${ where }: "${ k }" must be a non-empty array` ); return Array.isArray( o?.[ k ] ) ? o[ k ] : []; };

	[ 'title', 'heading', 'next' ].forEach( ( k ) => need( p, k, 'top' ) );
	if ( p.verdict && ( ! Array.isArray( p.verdict ) || p.verdict.length > 3 ) ) e.push( 'top: "verdict" is an array of at most 3 {label, value, note?}' );
	arr( p, 'views', 'top' ).forEach( ( v, i ) => {
		const w = `views[${ i }] (${ v.type })`;
		if ( ! TYPES.includes( v.type ) ) { e.push( `views[${ i }]: unknown type "${ v.type }", use one of ${ TYPES.join( ', ' ) }` ); return; }
		need( v, 'title', w );
		if ( v.type === 'anatomy' && ! v.steps && ! v.expected ) e.push( `${ w }: give "steps", "expected"/"actual", or both` );
		if ( v.type === 'causes' ) {
			need( v, 'question', w );
			arr( v, 'branches', w ).forEach( ( b, j ) => { if ( ! VERDICTS.includes( b.verdict ) ) e.push( `${ w } branches[${ j }]: verdict must be ${ VERDICTS.join( ' | ' ) }` ); } );
		}
		if ( v.type === 'states' ) arr( v, 'frames', w ).forEach( ( f, j ) => {
			need( f, 'title', `${ w } frames[${ j }]` );
			( f.tables || [] ).forEach( ( t, k ) => ( t.rows || [] ).forEach( ( r, m ) => {
				if ( ! Array.isArray( r ) && ! ROW_STATES.includes( r.state || '' ) ) e.push( `${ w } frames[${ j }].tables[${ k }].rows[${ m }]: state must be ${ ROW_STATES.filter( Boolean ).join( ' | ' ) }` );
			} ) );
		} );
		if ( v.type === 'conditions' ) { need( v, 'result', w ); arr( v, 'conditions', w ).forEach( ( c, j ) => need( c, 'title', `${ w } conditions[${ j }]` ) ); }
		if ( v.type === 'matrix' ) {
			const cols = arr( v, 'columns', w ).length;
			arr( v, 'rows', w ).forEach( ( r, j ) => {
				if ( ( r.cells || [] ).length !== cols ) e.push( `${ w } rows[${ j }]: ${ ( r.cells || [] ).length } cells for ${ cols } columns` );
				( r.cells || [] ).forEach( ( c, k ) => { if ( typeof c === 'object' && ! TONES.includes( c.tone || '' ) ) e.push( `${ w } rows[${ j }].cells[${ k }]: tone must be good | bad | muted` ); } );
			} );
		}
		if ( v.type === 'fixes' ) arr( v, 'options', w ).forEach( ( o, j ) => [ 'name', 'change', 'time', 'fixes' ].forEach( ( k ) => need( o, k, `${ w } options[${ j }]` ) ) );
		if ( v.type === 'evidence' || v.type === 'callout' ) arr( v, 'items', w );
	} );
	return e;
}

// ---------- Page. ----------

const CSS = `
:root{--bg:#f5f7f8;--surface:#fff;--sunk:#eaeef0;--fg:#16212a;--muted:#5a6872;--line:#d3dade;--accent:#0f7a7a;--accent-soft:#d8eeee;--ghost:#b7590b;--ghost-soft:#fbe8d6;--bad:#b3261e;--bad-soft:#f9dedc;--good:#23743b;--good-soft:#dcefe0;--font-body:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--font-mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0f1518;--surface:#161e22;--sunk:#1d272c;--fg:#e3eaee;--muted:#93a2ab;--line:#2b373d;--accent:#4cc2c0;--accent-soft:#163a3b;--ghost:#f0a35e;--ghost-soft:#3d2a17;--bad:#f2867d;--bad-soft:#3e1d1b;--good:#74c98c;--good-soft:#17331f;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0f1518;--surface:#161e22;--sunk:#1d272c;--fg:#e3eaee;--muted:#93a2ab;--line:#2b373d;--accent:#4cc2c0;--accent-soft:#163a3b;--ghost:#f0a35e;--ghost-soft:#3d2a17;--bad:#f2867d;--bad-soft:#3e1d1b;--good:#74c98c;--good-soft:#17331f;color-scheme:dark}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--fg);font-family:var(--font-body);font-size:16px;line-height:1.55;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:32px 64px}
main{max-width:880px;margin:0 auto;display:flex;flex-direction:column;gap:28px}
h1,h2,h3{text-wrap:balance;line-height:1.2;margin:0}
h1{font-size:clamp(28px,5vw,40px);font-weight:700;letter-spacing:-.01em}
h2{font-size:22px;font-weight:600}
h3{font-size:16px;font-weight:600}
p{margin:0;max-width:68ch}
code{font-family:var(--font-mono);font-size:.88em;background:var(--sunk);padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}
.eyebrow{font-family:var(--font-mono);font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.note{font-size:14px;color:var(--muted)}
header{display:flex;flex-direction:column;gap:10px}
.verdict{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:10px}
.verdict>div{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;min-width:0}
.verdict b{font-size:15px;overflow-wrap:anywhere}
.next{background:var(--accent-soft);border:1px solid var(--accent);border-radius:8px;padding:12px 14px}
.next b{color:var(--accent)}
section.view{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:20px;display:flex;flex-direction:column;gap:16px;min-width:0}
.steps{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:10px}
.steps>div{background:var(--sunk);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:6px;min-width:0;font-size:14px}
.steps .n{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.chips-compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px}
.chipbox{border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:10px;min-width:0}
.chipbox.ok{border-color:var(--good)}.chipbox.bad{border-color:var(--bad)}
.chipbox .label{font-family:var(--font-mono);font-size:13px;font-weight:600}
.chipbox.ok .label{color:var(--good)}.chipbox.bad .label{color:var(--bad)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{font-family:var(--font-mono);font-size:12px;background:var(--accent-soft);color:var(--fg);border-radius:4px;padding:2px 8px}
.chip.ghost{background:var(--ghost-soft);color:var(--ghost);outline:1.5px dashed var(--ghost);font-weight:600}
.chip.free{background:transparent;border:1px solid var(--line);color:var(--muted)}
.tree{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:0 18px}
.tree .root{align-self:center;background:var(--fg);color:var(--bg);border-radius:8px;padding:14px;font-weight:600}
.tree .root code{background:transparent;color:inherit}
.branches{display:flex;flex-direction:column;gap:10px;border-left:2px solid var(--line);padding-left:18px}
.branch{position:relative;border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;background:var(--sunk)}
.branch::before{content:"";position:absolute;left:-20px;top:22px;width:18px;border-top:2px solid var(--line)}
.branch.yes{background:var(--ghost-soft);border:1px solid var(--ghost)}
.branch.open{background:transparent;border:1px dashed var(--line)}
.pill{font-family:var(--font-mono);font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;border-radius:999px;padding:1px 8px;align-self:flex-start}
.pill.no{background:var(--surface);color:var(--muted);border:1px solid var(--line)}
.pill.yes{background:var(--ghost);color:var(--surface)}
.pill.open{color:var(--muted);border:1px dashed var(--muted)}
.why{font-size:14px;color:var(--muted)}
.frame{display:grid;grid-template-columns:34px minmax(0,1fr);gap:14px}
.rail{display:flex;flex-direction:column;align-items:center}
.dot{width:28px;height:28px;border-radius:50%;background:var(--sunk);border:2px solid var(--line);font-family:var(--font-mono);font-size:12px;font-weight:600;display:grid;place-items:center;flex:none}
.wire{flex:1;width:2px;background:var(--line);min-height:16px}
.frame:last-child .wire{display:none}
.frame.hot .dot{background:var(--bad-soft);border-color:var(--bad);color:var(--bad)}
.frame .body{padding-bottom:22px;display:flex;flex-direction:column;gap:10px;min-width:0}
.who{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.tables{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:10px}
.dbt{border:1px solid var(--line);border-radius:6px;overflow:hidden;min-width:0;font-family:var(--font-mono);font-size:12px}
.dbt .tn{background:var(--sunk);padding:5px 9px;color:var(--muted);border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.dbt .rows{padding:6px 9px;display:flex;flex-direction:column;gap:3px}
.r{display:flex;justify-content:space-between;gap:8px}
.r span{min-width:0;overflow-wrap:anywhere}
.r.new{color:var(--accent);font-weight:600}.r.gone{color:var(--muted);text-decoration:line-through}.r.stale{color:var(--ghost);font-weight:600}.r.meta{color:var(--muted);font-style:italic}
.dbt code{background:transparent;padding:0}
.counter{font-family:var(--font-mono);font-size:12px;display:inline-flex;gap:6px;align-items:center;align-self:flex-start}
.counter span{background:var(--sunk);border-radius:4px;padding:1px 7px}
.counter.reset span{background:var(--bad-soft);color:var(--bad)}
.scroll{overflow-x:auto}
.ft{display:flex;flex-direction:column;align-items:center;min-width:calc(var(--n) * 210px);padding:4px 2px}
.ft-top{background:var(--bad-soft);border:1.5px solid var(--bad);color:var(--bad);border-radius:8px;padding:10px 18px;font-weight:600;text-align:center}
.ft-stem{width:2px;height:14px;background:var(--line)}
.ft-gate{width:84px;height:46px;border:2px solid var(--fg);border-radius:42px 42px 6px 6px;display:grid;place-items:center;font-family:var(--font-mono);font-weight:600;font-size:14px;background:var(--surface)}
.ft-bar{width:calc(100% - 100% / var(--n));height:14px;border:2px solid var(--line);border-bottom:0}
.ft-inputs{width:100%;display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:12px}
.ft-in{display:flex;flex-direction:column;gap:8px;min-width:0}
.ft-node{background:var(--sunk);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:4px;font-size:14px}
.ft-node .src{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.ft-cut{border-radius:8px;padding:8px 12px;font-size:13px;display:flex;flex-direction:column;gap:2px}
.ft-cut.yes{background:var(--good-soft);border:1px solid var(--good)}.ft-cut.yes b{color:var(--good)}
.ft-cut.no{border:1px dashed var(--line);color:var(--muted)}
.insight{border-left:3px solid var(--accent);padding:4px 0 4px 12px}
table{border-collapse:collapse;width:100%;min-width:560px;font-size:14px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-family:var(--font-mono);font-size:12px;font-weight:500;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
tr.rec td:first-child{box-shadow:inset 3px 0 0 var(--accent)}
td.c,th.c{text-align:center}
.mk{display:inline-block;min-width:64px;font-family:var(--font-mono);font-size:12px;font-weight:600;border-radius:999px;padding:2px 8px}
.mk.good{background:var(--good-soft);color:var(--good)}.mk.bad{background:var(--bad-soft);color:var(--bad)}.mk.muted{color:var(--muted);border:1px dashed var(--line);font-weight:400}
tr.here td{background:var(--ghost-soft)}
.how{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.belief{background:var(--sunk);border-radius:8px;padding:12px 14px}
.belief ul,.evidence{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px}
.evidence{font-size:14px}
@media (max-width:680px){.verdict,.steps,.tables{grid-template-columns:minmax(0,1fr)}.tree{grid-template-columns:minmax(0,1fr);gap:12px}section.view{padding:16px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

function page( p ) {
	const verdict = p.verdict?.length ? `<div class="verdict" style="--n:${ p.verdict.length }">${ p.verdict.map( ( c ) => `<div><span class="eyebrow">${ md( c.label ) }</span><b>${ md( c.value ) }</b>${ opt( c.note, 'span', 'note' ) }</div>` ).join( '' ) }</div>` : '';
	let n = 0;
	const views = p.views.map( ( v ) => {
		const num = v.type === 'evidence' ? '' : `${ ++n } · `;
		return `<section class="view"><h2>${ num }${ md( v.title ) }</h2>${ opt( v.intro ) }${ RENDER[ v.type ]( v ) }${ opt( v.note, 'p', 'note' ) }</section>`;
	} ).join( '\n' );
	return `<title>${ esc( p.title ) }</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap">
<style>${ CSS }</style>
<main>
<header>${ opt( p.eyebrow, 'span', 'eyebrow' ) }<h1>${ md( p.heading ) }</h1>${ opt( p.summary ) }</header>
${ verdict }
<div class="next"><b>Next action:</b> ${ md( p.next ) }</div>
${ views }
</main>
`;
}

// ---------- CLI. ----------

const args = process.argv.slice( 2 );
if ( ! args.length || args.includes( '-h' ) || args.includes( '--help' ) ) {
	console.log( 'Usage: node pawa-explain.mjs <explain.json> [-o out.html]' );
	process.exit( args.length ? 0 : 1 );
}
const input = args[ 0 ];
const oi = args.indexOf( '-o' );
const out = oi > -1 ? args[ oi + 1 ] : join( dirname( input ), basename( input, extname( input ) ) + '.html' );

let data;
try {
	data = JSON.parse( readFileSync( input, 'utf8' ) );
} catch ( err ) {
	console.error( `Cannot read ${ input }: ${ err.message }` );
	process.exit( 1 );
}
const errors = validate( data );
if ( errors.length ) {
	console.error( errors.map( ( x ) => `- ${ x }` ).join( '\n' ) );
	process.exit( 1 );
}
writeFileSync( out, page( data ) );
console.log( out );

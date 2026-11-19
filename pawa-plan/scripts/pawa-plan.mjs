#!/usr/bin/env node
// Render a pawa-plan JSON file into one self-contained HTML page (inline SVG, light and dark themes).
// Usage: node pawa-plan.mjs <plan.json> [-o out.html]
// Zero dependencies. Prints the output path, or a list of errors and exits 1.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename, extname, join } from 'node:path';

const CW = 7.1; // Average glyph width of 13px IBM Plex Sans, in px.
const LH = 17; // Line height inside boxes.
const PAD_Y = 8;
const PAD_X = 12;
const STATUSES = ['done', 'doing', 'todo', 'blocked'];
const TYPES = ['tree', 'flow', 'deps', 'ladder', 'risks'];

const INFO = {
	tree: ['Issue tree', 'What does done include?', 'Left to right: the goal, its parts, then concrete steps.'],
	flow: ['Before / after flow', 'How does it work today, and what changes?', 'Time runs downward. Each column is one actor.'],
	deps: ['Dependency map', 'What order, and what can run in parallel?', 'Arrows mean "finish first". Blue is the longest remaining chain.'],
	ladder: ['Abstraction ladder', 'Am I solving the right problem?', 'Up asks why, down asks how. The task sits in the middle.'],
	risks: ['Pre-mortem', 'What could go wrong, and what do we do about it?', 'Top right is likely and costly: handle those first.'],
};

const LEGEND = {
	done: ['done', 'Done'],
	doing: ['doing', 'In progress'],
	todo: ['todo', 'To do'],
	blocked: ['bad', 'Blocked'],
	crit: ['crit', 'Critical path'],
	offcrit: ['todo', 'Off the critical path'],
	bad: ['bad', 'What breaks today'],
	good: ['done', 'What changes'],
};

// ---------- Helpers. ----------

const esc = ( s ) => String( s ?? '' ).replace( /[&<>"']/g, ( c ) => ( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ] ) );

function wrap( text, maxChars ) {
	const lines = [];
	let line = '';
	for ( const w of String( text ?? '' ).split( /\s+/ ).filter( Boolean ) ) {
		if ( ! line ) line = w;
		else if ( ( line + ' ' + w ).length <= maxChars ) line += ' ' + w;
		else { lines.push( line ); line = w; }
	}
	if ( line ) lines.push( line );
	return lines.length ? lines : [ '' ];
}

// Text lines with `backtick` spans rendered in the mono face; mono state carries across lines.
function textBlock( lines, x, y, cls = '', anchor = '' ) {
	let mono = false;
	return lines.map( ( ln, i ) => {
		let out = '';
		ln.split( '`' ).forEach( ( part, j ) => {
			if ( j > 0 ) mono = ! mono;
			if ( part ) out += mono ? `<tspan class="mono">${ esc( part ) }</tspan>` : esc( part );
		} );
		return `<text x="${ x }" y="${ y + i * LH }"${ cls ? ` class="${ cls }"` : '' }${ anchor ? ` text-anchor="${ anchor }"` : '' }>${ out }</text>`;
	} ).join( '' );
}

const boxH = ( n, m = 0 ) => PAD_Y * 2 + n * LH + ( m ? m * LH + 2 : 0 ) - 3;
const charsFor = ( w, reserve = 0 ) => Math.max( 8, Math.floor( ( w - 2 * PAD_X - reserve ) / CW ) );

function box( { x, y, w, h, lines, sub = [], cls, mark = '', markCls = '', anchor = '' } ) {
	h ??= boxH( lines.length, sub.length );
	const tx = anchor === 'middle' ? x + w / 2 : x + PAD_X;
	const base = y + PAD_Y + 13;
	let s = `<rect class="n ${ cls }" x="${ x }" y="${ y }" width="${ w }" height="${ h }" rx="6"/>`;
	s += textBlock( lines, tx, base, cls === 'root' ? 'on-accent' : '', anchor );
	if ( sub.length ) s += textBlock( sub, tx, base + lines.length * LH + 2, 'small', anchor );
	if ( mark ) s += `<text class="${ markCls }" x="${ x + w - 10 }" y="${ base }" text-anchor="end">${ esc( mark ) }</text>`;
	return s;
}

function statusMark( status ) {
	return { done: [ '✓', 't-done' ], doing: [ '●', 't-acc' ], blocked: [ '!', 't-bad' ] }[ status ] || [ '', '' ];
}

const markers = ( id ) => `<defs>
<marker id="ah-${ id }" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="ahc-${ id }" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="ahc" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>`;

const svg = ( w, h, label, body ) => `<svg viewBox="0 0 ${ Math.ceil( w ) } ${ Math.ceil( h ) }" style="max-width:${ Math.ceil( w ) }px;min-width:${ Math.min( Math.ceil( w ), 600 ) }px" role="img" aria-label="${ esc( label ) }">${ body }</svg>`;

// ---------- Tree. ----------

function renderTree( v ) {
	const root = { label: v.goal, children: v.children, isRoot: true };
	const levels = [];
	( function walk( n, d ) {
		n.depth = d;
		( levels[ d ] ??= [] ).push( n );
		( n.children || [] ).forEach( ( c ) => walk( c, d + 1 ) );
	} )( root, 0 );

	// Derive parent status and progress from the leaves.
	( function derive( n ) {
		if ( ! n.children?.length ) {
			n.status ||= 'todo';
			return { done: n.status === 'done' ? 1 : 0, total: 1 };
		}
		let done = 0, total = 0;
		n.children.forEach( ( c ) => { const s = derive( c ); done += s.done; total += s.total; } );
		const st = n.children.map( ( c ) => c.status );
		n.status ||= st.every( ( s ) => s === 'done' ) ? 'done' : st.includes( 'blocked' ) ? 'blocked' : st.some( ( s ) => s === 'done' || s === 'doing' ) ? 'doing' : 'todo';
		n.progress = `${ done }/${ total }`;
		return { done, total };
	} )( root );

	const maxDepth = levels.length - 1;
	const GAP_X = 40;
	const colW = levels.map( ( ns, d ) => {
		const longest = Math.max( ...ns.map( ( n ) => String( n.label ).length ) );
		const cap = d === 0 ? 210 : d === maxDepth ? 360 : 240;
		return Math.max( 150, Math.min( cap, Math.ceil( longest * CW ) + 2 * PAD_X + 34 ) );
	} );
	const colX = [];
	let acc = 10;
	colW.forEach( ( w, d ) => { colX[ d ] = acc; acc += w + GAP_X; } );
	const width = acc - GAP_X + 10;

	const shift = ( ns, dy ) => ns.forEach( ( n ) => { n.y += dy; n.cy += dy; shift( n.children || [], dy ); } );
	function place( n, yStart ) {
		n.w = colW[ n.depth ];
		n.x = colX[ n.depth ];
		n.lines = wrap( n.label, charsFor( n.w, n.children?.length ? 34 : 16 ) );
		n.h = boxH( n.lines.length );
		if ( ! n.children?.length ) {
			n.y = yStart;
			n.cy = yStart + n.h / 2;
			return yStart + n.h;
		}
		let y = yStart;
		const gap = n.depth === 0 ? 18 : 10;
		n.children.forEach( ( c, i ) => { y = place( c, i ? y + gap : y ); } );
		n.cy = ( n.children[ 0 ].cy + n.children.at( -1 ).cy ) / 2;
		n.y = n.cy - n.h / 2;
		if ( n.y < yStart ) {
			const dy = yStart - n.y;
			shift( n.children, dy );
			y += dy;
			n.y += dy;
			n.cy += dy;
		}
		return Math.max( y, n.y + n.h );
	}
	const height = place( root, 10 ) + 10;

	let edges = '', nodes = '';
	const used = new Set();
	( function draw( n ) {
		if ( n.children?.length ) {
			const px = n.x + n.w, mid = px + GAP_X / 2;
			n.children.forEach( ( c ) => { edges += `<path class="edge" d="M${ px } ${ n.cy } H${ mid } V${ c.cy } H${ c.x }"/>`; } );
		}
		let mark, markCls;
		if ( n.isRoot ) { mark = ''; }
		else if ( n.children?.length && n.status !== 'done' ) { mark = n.progress; markCls = 'small'; }
		else { [ mark, markCls ] = statusMark( n.status ); }
		if ( ! n.isRoot ) used.add( n.status );
		nodes += box( { x: n.x, y: n.y, w: n.w, lines: n.lines, cls: n.isRoot ? 'root' : n.status, mark, markCls } );
		( n.children || [] ).forEach( draw );
	} )( root );

	return { svg: svg( width, height, `Issue tree for: ${ v.goal }`, edges + nodes ), legend: STATUSES.filter( ( s ) => used.has( s ) ) };
}

// ---------- Flow (before / after swimlanes). ----------

function laneIndex( lanes, lane ) {
	if ( lane === 'all' ) return 'all';
	if ( typeof lane === 'number' ) return lane;
	if ( lane == null ) return lanes.length === 1 ? 0 : 'all';
	return lanes.indexOf( lane );
}

function renderFlow( v ) {
	const lanes = v.lanes, L = lanes.length;
	const laneW = 180, laneGap = 16, pad = 10, divGap = 30;
	const panelW = L * laneW + ( L - 1 ) * laneGap + 2 * pad;
	const used = new Set();
	let body = '', maxY = 0;

	v.panels.forEach( ( p, pi ) => {
		const px = pi * ( panelW + divGap );
		const laneX = ( i ) => px + pad + i * ( laneW + laneGap );
		let head = `<text class="head" x="${ px + pad }" y="22">${ esc( p.title ) }</text>`;
		lanes.forEach( ( ln, i ) => { head += `<text class="mono small" x="${ laneX( i ) + laneW / 2 }" y="50" text-anchor="middle">${ esc( ln ) }</text>`; } );
		let y = 62, boxes = '';
		p.steps.forEach( ( st ) => {
			const li = laneIndex( lanes, st.lane );
			const x = li === 'all' ? px + pad : laneX( li );
			const w = li === 'all' ? panelW - 2 * pad : laneW;
			const state = st.state || 'plain';
			if ( state !== 'plain' ) used.add( state );
			const lines = wrap( st.text, charsFor( w ) );
			boxes += box( { x, y, w, lines, cls: state, anchor: 'middle' } );
			y += boxH( lines.length ) + 10;
		} );
		let lifes = '';
		lanes.forEach( ( _, i ) => { lifes += `<line class="life" x1="${ laneX( i ) + laneW / 2 }" y1="58" x2="${ laneX( i ) + laneW / 2 }" y2="${ y }"/>`; } );
		if ( pi > 0 ) body += `<line class="divider" x1="${ px - divGap / 2 }" y1="6" x2="${ px - divGap / 2 }" y2="__H__"/>`;
		body += head + lifes + boxes;
		maxY = Math.max( maxY, y );
	} );

	const width = v.panels.length * panelW + ( v.panels.length - 1 ) * divGap;
	const height = maxY + 4;
	body = body.replaceAll( '__H__', String( height - 4 ) );
	return { svg: svg( width, height, 'Before and after flow', body ), legend: [ 'bad', 'good' ].filter( ( s ) => used.has( s ) ) };
}

// ---------- Dependency map. ----------

function renderDeps( v, vi ) {
	const byId = new Map( v.nodes.map( ( n ) => [ n.id, { ...n, after: n.after || [], status: n.status || 'todo' } ] ) );
	const layer = new Map();
	const L = ( id ) => {
		if ( ! layer.has( id ) ) { const n = byId.get( id ); layer.set( id, n.after.length ? 1 + Math.max( ...n.after.map( L ) ) : 0 ); }
		return layer.get( id );
	};
	byId.forEach( ( _, id ) => L( id ) );

	// Critical path: the longest chain of remaining work (done nodes weigh 0).
	const dist = new Map(), prev = new Map();
	const D = ( id ) => {
		if ( dist.has( id ) ) return dist.get( id );
		const n = byId.get( id );
		let best = 0, bp = null;
		n.after.forEach( ( a ) => { const d = D( a ); if ( d > best ) { best = d; bp = a; } } );
		const own = n.status === 'done' ? 0 : ( n.size ?? 1 );
		dist.set( id, own + best );
		prev.set( id, bp );
		return own + best;
	};
	let end = null;
	byId.forEach( ( _, id ) => { if ( end === null || D( id ) > D( end ) ) end = id; } );
	const crit = new Set();
	if ( D( end ) > 1 ) for ( let c = end; c; c = prev.get( c ) ) crit.add( c );

	const colW = 180, gapX = 44, gapY = 18;
	const cols = [];
	byId.forEach( ( n, id ) => ( cols[ layer.get( id ) ] ??= [] ).push( n ) );
	cols.forEach( ( col, ci ) => {
		if ( ci > 0 ) {
			const bary = ( n ) => n.after.reduce( ( s, a ) => s + byId.get( a ).cy, 0 ) / n.after.length;
			col.forEach( ( n ) => { n.bary = bary( n ); } );
			col.sort( ( a, b ) => a.bary - b.bary );
		}
		let y = 0;
		col.forEach( ( n ) => {
			n.x = 10 + ci * ( colW + gapX );
			n.w = colW;
			n.lines = wrap( n.label, charsFor( colW, 16 ) );
			n.sub = n.note ? wrap( n.note, Math.floor( charsFor( colW ) * 1.1 ) ) : [];
			n.h = boxH( n.lines.length, n.sub.length );
			n.y = y;
			n.cy = y + n.h / 2;
			y += n.h + gapY;
		} );
		col.h = y - gapY;
	} );
	const maxH = Math.max( ...cols.map( ( c ) => c.h ) );
	cols.forEach( ( col ) => {
		const dy = 10 + ( maxH - col.h ) / 2;
		col.forEach( ( n ) => { n.y += dy; n.cy += dy; } );
	} );

	let edges = '', nodes = '';
	const used = new Set();
	byId.forEach( ( n ) => {
		n.after.forEach( ( a ) => {
			const s = byId.get( a );
			const isCrit = crit.has( n.id ) && prev.get( n.id ) === a;
			const sx = s.x + s.w, vx = n.x - gapX / 2;
			edges += `<path class="edge${ isCrit ? ' crit' : '' }" d="M${ sx } ${ s.cy } H${ vx } V${ n.cy } H${ n.x - 2 }" marker-end="url(#${ isCrit ? 'ahc' : 'ah' }-${ vi })"/>`;
		} );
		let cls = n.status;
		if ( n.status !== 'done' && crit.has( n.id ) ) cls = 'crit';
		used.add( cls === 'todo' && crit.size ? 'offcrit' : cls );
		const [ mark, markCls ] = statusMark( n.status );
		nodes += box( { x: n.x, y: n.y, w: n.w, lines: n.lines, sub: n.sub, cls, mark, markCls } );
	} );

	const width = 10 + cols.length * colW + ( cols.length - 1 ) * gapX + 10;
	const order = [ 'done', 'crit', 'doing', 'offcrit', 'todo', 'blocked' ];
	return { svg: svg( width, maxH + 20, 'Dependency map', markers( vi ) + edges + nodes ), legend: order.filter( ( s ) => used.has( s ) ) };
}

// ---------- Abstraction ladder. ----------

function renderLadder( v, vi ) {
	const W = 720, bw = 480, bx = ( W - bw ) / 2, gap = 34;
	let y = 10, body = markers( vi );
	const whys = [ ...( v.why || [] ) ].reverse(); // Furthest goal on top.
	whys.forEach( ( t, i ) => {
		const lines = wrap( t, charsFor( bw ) );
		const h = boxH( lines.length );
		body += box( { x: bx, y, w: bw, lines, cls: 'plain', anchor: 'middle' } );
		y += h + gap;
		body += `<path class="edge" d="M${ W / 2 } ${ y - 4 } V${ y - gap + 4 }" marker-end="url(#ah-${ vi })"/><text class="small" x="${ W / 2 + 10 }" y="${ y - gap / 2 + 4 }">why?</text>`;
	} );
	const tl = wrap( v.task, charsFor( bw ) );
	const th = boxH( tl.length );
	body += box( { x: bx, y, w: bw, lines: tl, cls: 'root', anchor: 'middle' } );
	y += th;
	const hows = v.how || [];
	if ( hows.length ) {
		const n = hows.length, g = 12, hw = ( W - 20 - ( n - 1 ) * g ) / n;
		const top = y + gap + 6, mid = y + gap / 2 + 3;
		body += `<text class="small" x="${ W / 2 + 10 }" y="${ mid - 4 }">how?</text>`;
		const items = hows.map( ( t ) => wrap( t, charsFor( hw ) ) );
		const hh = Math.max( ...items.map( ( l ) => boxH( l.length ) ) );
		items.forEach( ( lines, i ) => {
			const hx = 10 + i * ( hw + g );
			body += `<path class="edge" d="M${ W / 2 } ${ y } V${ mid } H${ hx + hw / 2 } V${ top - 2 }" marker-end="url(#ah-${ vi })"/>`;
			body += box( { x: hx, y: top, w: hw, h: hh, lines, cls: 'todo', anchor: 'middle' } );
		} );
		y = top + hh;
	}
	return { svg: svg( W, y + 10, 'Abstraction ladder', body ), legend: [] };
}

// ---------- Pre-mortem risk matrix. ----------

function renderRisks( v ) {
	const cell = 96, gx = 46, gy = 10, gridW = cell * 3;
	const level = ( s ) => ( s >= 6 ? 'bad' : s >= 3 ? 'warn' : 'plain' );
	const risks = v.risks.map( ( r ) => ( { ...r, score: r.likelihood * r.impact } ) ).sort( ( a, b ) => b.score - a.score );
	let body = '';
	for ( let li = 1; li <= 3; li++ ) {
		for ( let im = 1; im <= 3; im++ ) {
			body += `<rect class="cell ${ level( li * im ) }" x="${ gx + ( li - 1 ) * cell }" y="${ gy + ( 3 - im ) * cell }" width="${ cell }" height="${ cell }"/>`;
		}
	}
	[ 'Low', 'Med', 'High' ].forEach( ( t, i ) => {
		body += `<text class="small" x="${ gx + i * cell + cell / 2 }" y="${ gy + gridW + 16 }" text-anchor="middle">${ t }</text>`;
		body += `<text class="small" x="${ gx - 8 }" y="${ gy + ( 2 - i ) * cell + cell / 2 + 4 }" text-anchor="end">${ t }</text>`;
	} );
	body += `<text class="small" x="${ gx + gridW / 2 }" y="${ gy + gridW + 34 }" text-anchor="middle">Likelihood</text>`;
	body += `<text class="small" x="12" y="${ gy + gridW / 2 }" text-anchor="middle" transform="rotate(-90 12 ${ gy + gridW / 2 })">Impact</text>`;

	const perCell = new Map();
	const offs = [ [ -20, -20 ], [ 20, -20 ], [ -20, 20 ], [ 20, 20 ], [ 0, 0 ] ];
	risks.forEach( ( r, i ) => {
		const key = `${ r.likelihood },${ r.impact }`;
		const k = perCell.get( key ) || 0;
		perCell.set( key, k + 1 );
		const [ ox, oy ] = offs[ k % offs.length ];
		const cx = gx + ( r.likelihood - 1 ) * cell + cell / 2 + ox, cy = gy + ( 3 - r.impact ) * cell + cell / 2 + oy;
		body += `<circle class="dot ${ level( r.score ) }" cx="${ cx }" cy="${ cy }" r="12"/><text class="dot-t" x="${ cx }" y="${ cy + 4 }" text-anchor="middle">${ i + 1 }</text>`;
	} );

	const lx = gx + gridW + 40, lw = 400;
	let y = gy;
	risks.forEach( ( r, i ) => {
		const lines = wrap( r.text, Math.floor( ( lw - 34 ) / CW ) );
		const sub = r.mitigation ? wrap( 'Mitigation: ' + r.mitigation, Math.floor( ( lw - 34 ) / ( CW * 0.92 ) ) ) : [];
		body += `<circle class="dot ${ level( r.score ) }" cx="${ lx + 11 }" cy="${ y + 11 }" r="11"/><text class="dot-t" x="${ lx + 11 }" y="${ y + 15 }" text-anchor="middle">${ i + 1 }</text>`;
		body += textBlock( lines, lx + 30, y + 15 );
		if ( sub.length ) body += textBlock( sub, lx + 30, y + 15 + lines.length * LH + 2, 'small' );
		if ( r.status === 'done' ) body += `<text class="t-done" x="${ lx + lw }" y="${ y + 15 }" text-anchor="end">✓</text>`;
		y += ( lines.length + sub.length ) * LH + 18;
	} );
	const height = Math.max( gy + gridW + 44, y );
	return { svg: svg( lx + lw + 10, height, 'Pre-mortem risk matrix', body ), legend: [] };
}

// ---------- Validation. ----------

function validate( p ) {
	const e = [];
	const req = ( ok, msg ) => { if ( ! ok ) e.push( msg ); };
	const st = ( s, at ) => req( s == null || STATUSES.includes( s ), `${ at }.status must be one of ${ STATUSES.join( ', ' ) }` );
	req( typeof p.title === 'string' && p.title.trim(), 'title: required string' );
	req( Array.isArray( p.views ) && p.views.length, 'views: required non-empty array' );
	( Array.isArray( p.views ) ? p.views : [] ).forEach( ( v, i ) => {
		const at = `views[${ i }]`;
		if ( ! TYPES.includes( v.type ) ) { e.push( `${ at }.type must be one of ${ TYPES.join( ', ' ) }` ); return; }
		if ( v.type === 'tree' ) {
			req( v.goal, `${ at }.goal: required` );
			req( Array.isArray( v.children ) && v.children.length, `${ at }.children: required non-empty array` );
			( function walk( ns, path ) {
				( ns || [] ).forEach( ( n, j ) => {
					req( n.label, `${ path }[${ j }].label: required` );
					st( n.status, `${ path }[${ j }]` );
					if ( n.children ) walk( n.children, `${ path }[${ j }].children` );
				} );
			} )( v.children, `${ at }.children` );
		}
		if ( v.type === 'flow' ) {
			req( Array.isArray( v.lanes ) && v.lanes.length, `${ at }.lanes: required non-empty array` );
			req( Array.isArray( v.panels ) && v.panels.length, `${ at }.panels: required non-empty array` );
			( v.panels || [] ).forEach( ( pn, j ) => {
				req( Array.isArray( pn.steps ) && pn.steps.length, `${ at }.panels[${ j }].steps: required non-empty array` );
				( pn.steps || [] ).forEach( ( s, k ) => {
					const sat = `${ at }.panels[${ j }].steps[${ k }]`;
					req( s.text, `${ sat }.text: required` );
					const li = laneIndex( v.lanes || [], s.lane );
					req( li === 'all' || ( li >= 0 && li < ( v.lanes || [] ).length ), `${ sat }.lane: "${ s.lane }" is not a lane name, index or "all"` );
					req( s.state == null || [ 'plain', 'bad', 'good' ].includes( s.state ), `${ sat }.state must be plain, bad or good` );
				} );
			} );
		}
		if ( v.type === 'deps' ) {
			req( Array.isArray( v.nodes ) && v.nodes.length, `${ at }.nodes: required non-empty array` );
			const ids = new Set();
			( v.nodes || [] ).forEach( ( n, j ) => {
				req( n.id && ! ids.has( n.id ), `${ at }.nodes[${ j }].id: required and unique` );
				ids.add( n.id );
				req( n.label, `${ at }.nodes[${ j }].label: required` );
				st( n.status, `${ at }.nodes[${ j }]` );
			} );
			( v.nodes || [] ).forEach( ( n ) => ( n.after || [] ).forEach( ( a ) => req( ids.has( a ), `${ at }: node "${ n.id }" is after unknown id "${ a }"` ) ) );
			const color = new Map();
			const byId = new Map( ( v.nodes || [] ).map( ( n ) => [ n.id, n ] ) );
			const dfs = ( id ) => {
				if ( color.get( id ) === 1 ) return true;
				if ( color.get( id ) === 2 || ! byId.has( id ) ) return false;
				color.set( id, 1 );
				const cyc = ( byId.get( id ).after || [] ).some( dfs );
				color.set( id, 2 );
				return cyc;
			};
			req( ! [ ...byId.keys() ].some( dfs ), `${ at }: the "after" links form a cycle` );
		}
		if ( v.type === 'ladder' ) {
			req( v.task, `${ at }.task: required` );
			req( ( v.why || [] ).length || ( v.how || [] ).length, `${ at }: give at least one why or how` );
		}
		if ( v.type === 'risks' ) {
			req( Array.isArray( v.risks ) && v.risks.length, `${ at }.risks: required non-empty array` );
			( v.risks || [] ).forEach( ( r, j ) => {
				req( r.text, `${ at }.risks[${ j }].text: required` );
				req( [ 1, 2, 3 ].includes( r.likelihood ) && [ 1, 2, 3 ].includes( r.impact ), `${ at }.risks[${ j }]: likelihood and impact must be 1, 2 or 3` );
			} );
		}
	} );
	return e;
}

// ---------- Page. ----------

const RENDER = { tree: renderTree, flow: renderFlow, deps: renderDeps, ladder: renderLadder, risks: renderRisks };

const CSS = `
:root{--bg:#f5f6f8;--panel:#fff;--fg:#1b2230;--muted:#5d6677;--line:#9aa3b4;--rule:#dde1e8;--accent:#3a4fd0;--accent-soft:#e6e9fb;--done:#1f8a5b;--done-soft:#e1f3ea;--bad:#c2412d;--bad-soft:#fbe7e3;--warn:#b7791f;--warn-soft:#fbf1dc;--todo-soft:#f1f2f5;
--display:"Space Grotesk","Segoe UI",system-ui,sans-serif;--body:"IBM Plex Sans","Segoe UI",system-ui,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#12151c;--panel:#1a1f29;--fg:#e4e8f0;--muted:#98a1b3;--line:#5c6578;--rule:#2a3140;--accent:#8e9cff;--accent-soft:#252c4d;--done:#4cc48c;--done-soft:#17352a;--bad:#f07a63;--bad-soft:#3d221d;--warn:#e0a84a;--warn-soft:#3a2f1a;--todo-soft:#222835;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#12151c;--panel:#1a1f29;--fg:#e4e8f0;--muted:#98a1b3;--line:#5c6578;--rule:#2a3140;--accent:#8e9cff;--accent-soft:#252c4d;--done:#4cc48c;--done-soft:#17352a;--bad:#f07a63;--bad-soft:#3d221d;--warn:#e0a84a;--warn-soft:#3a2f1a;--todo-soft:#222835;color-scheme:dark}
body{background:var(--bg);color:var(--fg);font-family:var(--body);font-size:15px;line-height:1.55}
.wrap{max-width:1180px;margin:0 auto;padding-block:40px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:grid;gap:36px}
header{display:grid;gap:10px;max-width:70ch}
.eyebrow{font-family:var(--mono);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
h1{font-family:var(--display);font-weight:600;font-size:30px;line-height:1.15;margin:0;text-wrap:balance}
h2{font-family:var(--display);font-weight:600;font-size:21px;margin:0;text-wrap:balance}
p{margin:0}.lede{color:var(--muted)}
code{font-family:var(--mono);font-size:.92em}
.next{display:flex;gap:12px;align-items:baseline;background:var(--accent-soft);border:1px solid var(--accent);border-radius:8px;padding:12px 16px}
.next b{font-family:var(--mono);font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);white-space:nowrap}
.view{display:grid;grid-template-columns:190px 1fr;gap:24px;padding-top:26px;border-top:1px solid var(--rule)}
.rail{display:grid;gap:12px;align-content:start;min-width:0}
.rail dl{margin:0;display:grid;gap:8px}
.rail dt{font-family:var(--mono);font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.rail dd{margin:0;font-size:14px}
.main{min-width:0;display:grid;gap:10px}
.figure{background:var(--panel);border:1px solid var(--rule);border-radius:8px;overflow-x:auto;padding:16px}
.figure svg{display:block;width:100%;height:auto;margin:0 auto}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;color:var(--muted)}
.legend span{display:inline-flex;align-items:center;gap:6px}
.sw{width:12px;height:12px;border-radius:3px;border:1.5px solid;display:inline-block}
.sw.done{background:var(--done-soft);border-color:var(--done)}.sw.doing{background:var(--accent-soft);border-color:var(--accent);border-style:dashed}
.sw.todo{background:var(--todo-soft);border-color:var(--line)}.sw.bad{background:var(--bad-soft);border-color:var(--bad)}.sw.crit{background:var(--accent-soft);border-color:var(--accent)}
.note{font-size:14px;color:var(--muted);max-width:75ch}
svg text{font-family:var(--body);fill:var(--fg);font-size:13px}
svg .mono{font-family:var(--mono);font-size:12px}
svg .small{font-size:11.5px;fill:var(--muted)}
svg .head{font-family:var(--display);font-weight:600;font-size:15px}
svg .on-accent{fill:var(--panel);font-weight:600}
svg .n{stroke-width:1.5}
svg .n.root{fill:var(--accent);stroke:var(--accent)}
svg .n.done,svg .n.good{fill:var(--done-soft);stroke:var(--done)}
svg .n.doing{fill:var(--accent-soft);stroke:var(--accent);stroke-dasharray:5 3}
svg .n.todo{fill:var(--todo-soft);stroke:var(--line)}
svg .n.blocked,svg .n.bad{fill:var(--bad-soft);stroke:var(--bad)}
svg .n.crit{fill:var(--accent-soft);stroke:var(--accent);stroke-width:2}
svg .n.plain{fill:var(--panel);stroke:var(--line)}
svg .edge{fill:none;stroke:var(--line);stroke-width:1.5}
svg .edge.crit{stroke:var(--accent);stroke-width:2.5}
svg .ah{fill:var(--line)}svg .ahc{fill:var(--accent)}
svg .life{stroke:var(--rule);stroke-width:1.5;stroke-dasharray:4 4}
svg .divider{stroke:var(--rule);stroke-width:1.5}
svg .t-done{fill:var(--done);font-weight:600}svg .t-bad{fill:var(--bad);font-weight:600}svg .t-acc{fill:var(--accent);font-weight:600}
svg .cell{stroke:var(--panel);stroke-width:3}
svg .cell.bad{fill:var(--bad-soft)}svg .cell.warn{fill:var(--warn-soft)}svg .cell.plain{fill:var(--todo-soft)}
svg .dot{stroke-width:1.5}svg .dot.bad{fill:var(--bad);stroke:var(--bad)}svg .dot.warn{fill:var(--warn);stroke:var(--warn)}svg .dot.plain{fill:var(--line);stroke:var(--line)}
svg .dot-t{fill:var(--panel);font-family:var(--mono);font-size:11.5px;font-weight:500}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:760px){.view{grid-template-columns:1fr}h1{font-size:25px}}
`;

function inline( s ) {
	let mono = false;
	return String( s ?? '' ).split( '`' ).map( ( part, j ) => { if ( j > 0 ) mono = ! mono; return mono ? `<code>${ esc( part ) }</code>` : esc( part ); } ).join( '' );
}

function page( p ) {
	const today = new Date().toISOString().slice( 0, 10 );
	const views = p.views.map( ( v, i ) => {
		const [ name, answers, reads ] = INFO[ v.type ];
		const { svg: figure, legend } = RENDER[ v.type ]( v, i );
		const leg = legend.length ? `<div class="legend">${ legend.map( ( k ) => `<span><i class="sw ${ LEGEND[ k ][ 0 ] }"></i>${ LEGEND[ k ][ 1 ] }</span>` ).join( '' ) }</div>` : '';
		return `<section class="view" aria-labelledby="v${ i }">
<div class="rail"><h2 id="v${ i }">${ esc( v.title || name ) }</h2><dl><dt>Answers</dt><dd>${ esc( answers ) }</dd><dt>Reads as</dt><dd>${ esc( reads ) }</dd></dl></div>
<div class="main"><div class="figure">${ figure }</div>${ leg }${ v.note ? `<p class="note">${ inline( v.note ) }</p>` : '' }</div>
</section>`;
	} ).join( '\n' );
	return `<title>${ esc( p.title ) }</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Space+Grotesk:wght@500;600&display=swap">
<style>${ CSS }</style>
<div class="wrap">
<header><div class="eyebrow">${ esc( p.eyebrow ? `${ p.eyebrow } · updated ${ today }` : `Updated ${ today }` ) }</div><h1>${ esc( p.heading || p.title ) }</h1>${ p.summary ? `<p class="lede">${ inline( p.summary ) }</p>` : '' }</header>
${ p.next ? `<div class="next"><b>Next step</b><span>${ inline( p.next ) }</span></div>` : '' }
${ views }
</div>
`;
}

// ---------- CLI. ----------

const args = process.argv.slice( 2 );
if ( ! args.length || args.includes( '-h' ) || args.includes( '--help' ) ) {
	console.log( 'Usage: node pawa-plan.mjs <plan.json> [-o out.html]' );
	process.exit( args.length ? 0 : 1 );
}
const input = args[ 0 ];
const oi = args.indexOf( '-o' );
const out = oi > -1 ? args[ oi + 1 ] : join( dirname( input ), basename( input, extname( input ) ) + '.html' );
let plan;
try {
	plan = JSON.parse( readFileSync( input, 'utf8' ) );
} catch ( err ) {
	console.error( `Cannot read ${ input }: ${ err.message }` );
	process.exit( 1 );
}
const errors = validate( plan );
if ( errors.length ) {
	console.error( errors.map( ( m ) => `- ${ m }` ).join( '\n' ) );
	process.exit( 1 );
}
writeFileSync( out, page( plan ) );
console.log( out );

// Public interface of the beam module (see the ticket "Build 4: beam model and analyze").
export type { Beam, Constraint, ConstraintKind, Hinge, Imposed, Load } from './model';
export { REACTIONS } from './model';
export { analyze, MAX_DEGREE } from './analyze';
export type { Analysis, Degree } from './analyze';
export { beamFromCatalogue } from './catalogue';
export type { CatalogueBeam, CatalogueItem } from './catalogue';

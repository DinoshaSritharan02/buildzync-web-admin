import { TestBed } from '@angular/core/testing';
import { BzIconComponent } from './bz-icon';

describe('BzIconComponent', () => {
  it('renders an SVG element with the requested size', () => {
    TestBed.configureTestingModule({ imports: [BzIconComponent] });
    const fixture = TestBed.createComponent(BzIconComponent);
    fixture.componentRef.setInput('name', 'shield');
    fixture.componentRef.setInput('size', 20);
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('width')).toBe('20');
    expect(svg.getAttribute('height')).toBe('20');
  });
});

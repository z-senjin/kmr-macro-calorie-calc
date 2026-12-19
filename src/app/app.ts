import { Component } from '@angular/core';
import { FormComponent } from './form/form.component';

@Component({
  selector: 'app-root',
  imports: [FormComponent],
  template: '<app-form />'
})
export class App {}

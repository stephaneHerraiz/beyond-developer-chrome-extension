import { Component, OnInit, ViewChild } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MatAccordion } from '@angular/material/expansion';
import { jwtDecode } from 'jwt-decode';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  
})
export class AppComponent  implements OnInit {
  @ViewChild(MatAccordion) accordion: MatAccordion | undefined;

  logged = false;
  token = '';
  decodedToken : any = {};
  urlFormControl = new FormControl('', [Validators.required, Validators.pattern('https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)')]);
  keycloakUrlFormControl = new FormControl('', [Validators.required, Validators.pattern('https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)')]);
  clientIdFormControl = new FormControl('', [Validators.required]);
  rulesApplied: boolean = false;;

  constructor() {}

  async ngOnInit() {
   const storage: any = await chrome.storage.sync.get([
      'token',
      'rulesApplied',
      'url',
      'clientId',
      'expires_in',
      'refresh_token',
      'keycloakUrl'
    ]);
    const _token = storage.token;
    this.rulesApplied = storage.rulesApplied === 'true' ? true : false;
    if(storage.keycloakUrl) {
      this.keycloakUrlFormControl.setValue(storage.keycloakUrl);
    }
    if(storage.url) {
      this.urlFormControl.setValue(storage.url);
    }
    if(storage.clientId) {
      this.clientIdFormControl.setValue(storage.clientId);
    }
    
    if(_token) {
      this.logged = true;
      this.token = _token;
      this.decodedToken = jwtDecode(_token);
    } else {
      this.token = 'not logged'
    }
  }

  async logout() {
    await chrome.runtime.sendMessage({
      command: 'logout',
    });
    this.logged = false;
    this.token = 'not logged'
    this.decodedToken = {};
  }

  async login() {
    const clientId = this.clientIdFormControl.getRawValue() || '';
    const url = this.urlFormControl.getRawValue() || '';
    const keycloakUrl = this.keycloakUrlFormControl.getRawValue() || '';
    await chrome.storage.sync.set({
      'keycloakUrl': keycloakUrl,
      'url': url,
      'clientId': clientId
    });
    const result = await chrome.runtime.sendMessage({
      command: 'login',
      clientId,
      url,
      keycloakUrl
    });
    this.logged = true;
    await this.applyRules();
    await chrome.runtime.sendMessage({
      command: 'start_refresh_token'
    });
    
  }
  public onAppliedRuleschanged(appliedRules: boolean) {
    if (appliedRules) {
      this.applyRules();
    } else {
      this.removeRules();
    }
  }

  private async applyRules() {
    await chrome.runtime.sendMessage({
      command: 'apply',
    });
    this.rulesApplied = true;
    await chrome.storage.sync.set({
      'rulesApplied':'true'
    });
  }

  private async removeRules() {
    await chrome.runtime.sendMessage({
      command: 'remove',
    });
    this.rulesApplied = false;
    await chrome.storage.sync.set({
      'rulesApplied':'false'
    });
  }

}

import Phaser from 'phaser';
import './styles/main.css';
import { config } from './game/config.js';
import BootScene from './game/scenes/BootScene.js';
import MenuScene from './game/scenes/MenuScene.js';
import GarageScene from './game/scenes/GarageScene.js';
import TrackSelectScene from './game/scenes/TrackSelectScene.js';
import TimeTrialScene from './game/scenes/TimeTrialScene.js';
import LobbyScene from './game/scenes/LobbyScene.js';
import RaceScene from './game/scenes/RaceScene.js';
import ResultsScene from './game/scenes/ResultsScene.js';

new Phaser.Game({
  ...config,
  scene: [BootScene, MenuScene, GarageScene, TrackSelectScene, TimeTrialScene, LobbyScene, RaceScene, ResultsScene],
});
